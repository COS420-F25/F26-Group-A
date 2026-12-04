import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { db } from "@authent/auth.js";
import { getResponses } from "@groups/groupService";
import { sharedTimes, studentsFromSurvey } from "@groups/groupRounds";

function latestPublication(records) {
  return records.sort((a, b) =>
    (b.publishedAt?.toMillis() ?? 0) - (a.publishedAt?.toMillis() ?? 0)
      || b.roundNumber - a.roundNumber
      || a.survey.id.localeCompare(b.survey.id),
  )[0] ?? null;
}

async function findLatestPublishedRound(instructorUid) {
  const surveys = await getDocs(
    query(collection(db, "surveys"), where("createdBy", "==", instructorUid)),
  );

  const results = await Promise.all(surveys.docs.map(async (surveyDoc) => {
    const rounds = await getDocs(
      query(collection(surveyDoc.ref, "rounds"), where("status", "==", "published")),
    );

    return rounds.docs.map((roundDoc) => {
      const round = roundDoc.data();
      return {
        ...round,
        // Older round documents may only have the round number in the document ID.
        roundNumber: round.roundNumber ?? Number(roundDoc.id.replace(/^round-/, "")),
        survey: { ...surveyDoc.data(), id: surveyDoc.id },
      };
    });
  }));

  return latestPublication(results.flat());
}

async function loadMemberProfiles(groups) {
  const memberIds = [...new Set(groups.flatMap((group) => group.memberIds))];
  const profiles = await Promise.all(memberIds.map(async (uid) => {
    try {
      return await getDoc(doc(db, "users", uid));
    } catch (error) {
      // A former member's profile may no longer be readable.
      if (error.code === "permission-denied") return null;
      throw error;
    }
  }));

  return profiles.filter((profile) => profile?.exists()).map((profile) => {
    const { displayName } = profile.data();
    return { uid: profile.id, name: displayName };
  });
}

function groupMembers(group, studentById) {
  return group.memberIds.map((uid) => ({
    uid,
    name: studentById.get(uid)?.name || "Student",
  }));
}

export async function loadReflectionGroups(instructorUid) {
  const published = await findLatestPublishedRound(instructorUid);
  if (!published) return null;

  const { survey, roundNumber, studentNote } = published;
  const snapshots = await getDocs(query(
    collection(db, "surveys", survey.id, "groups"),
    where("roundNumber", "==", roundNumber),
  ));
  const groups = snapshots.docs.map((snapshot) => ({ ...snapshot.data(), id: snapshot.id }));

  const hasLegacyGroups = groups.some((group) => group.meetingSlots === undefined);
  const [profiles, responses] = await Promise.all([
    loadMemberProfiles(groups),
    hasLegacyGroups ? getResponses(survey.id) : [],
  ]);
  const students = studentsFromSurvey(survey, profiles, responses);
  const studentById = new Map(students.map((student) => [student.uid, student]));

  return {
    surveyId: survey.id,
    roundNumber,
    surveyTitle: survey.title,
    studentNote: studentNote ?? "",
    groups: groups
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      .map((group) => {
        // Older rounds only have current survey answers to fall back on.
        const assignedStudents = group.memberIds.map((uid) => studentById.get(uid));
        const usesCurrentAvailability = group.meetingSlots === undefined
          && assignedStudents.length > 0
          && assignedStudents.every((student) => student?.responded);

        return {
          id: group.id,
          name: group.name,
          members: groupMembers(group, studentById),
          meetingSlots: usesCurrentAvailability ? sharedTimes(assignedStudents) : (group.meetingSlots ?? null),
          usesCurrentAvailability,
        };
      }),
  };
}

export async function loadStudentReflectionGroup(studentUid) {
  const surveys = await getDocs(collection(db, "surveys"));
  const results = await Promise.all(surveys.docs.map(async (surveyDoc) => {
    // Match the published-group membership rule in the query itself.
    const assignments = await getDocs(query(
      collection(surveyDoc.ref, "groups"),
      where("memberIds", "array-contains", studentUid),
    ));

    return assignments.docs.map((assignment) => ({
      ...assignment.data(),
      id: assignment.id,
      survey: { id: surveyDoc.id, title: surveyDoc.data().title },
    }));
  }));

  const assignment = latestPublication(results.flat());
  if (!assignment) return null;

  const profiles = await loadMemberProfiles([assignment]);
  const studentById = new Map(profiles.map((student) => [student.uid, student]));

  return {
    surveyId: assignment.survey.id,
    surveyTitle: assignment.survey.title,
    roundNumber: assignment.roundNumber,
    studentNote: assignment.studentNote ?? "",
    group: {
      id: assignment.id,
      name: assignment.name,
      members: groupMembers(assignment, studentById),
      // Older group documents may lack saved options. Student reads stay within the published group.
      meetingSlots: assignment.meetingSlots ?? null,
    },
  };
}
