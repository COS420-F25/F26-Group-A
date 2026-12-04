import { collection, deleteDoc, doc, getDoc, getDocs, runTransaction, serverTimestamp, setDoc } from "firebase/firestore";
import { getStudents } from "@survey/surveyService";
import { HOUR_REQUEST_MESSAGE } from "@groups/groupRounds";

const database = async () => (await import("@authent/auth.js")).db;
const blockEntries = (db, courseId, uid) => collection(db, "courses", courseId, "blockLists", uid, "entries");
const logFailure = (action) => (err) => console.error(`Block list ${action} failed:`, err?.message ?? err);

export async function getSurvey(surveyId) {
  const snap = await getDoc(doc(await database(), "surveys", surveyId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function getResponses(surveyId) {
  const snap = await getDocs(collection(await database(), "surveys", surveyId, "responses"));
  return snap.docs.map((d) => d.data());
}

export async function getLatestRound(surveyId) {
  const snap = await getDocs(collection(await database(), "surveys", surveyId, "rounds"));
  const rounds = snap.docs.map((d) => d.data()).sort((a, b) => b.roundNumber - a.roundNumber);
  return rounds[0] ?? null;
}

export async function saveRound(surveyId, user, round) {
  const db = await database();
  const roundRef = doc(db, "surveys", surveyId, "rounds", `round-${round.roundNumber}`);

  return runTransaction(db, async (transaction) => {
    const current = await transaction.get(roundRef);

    // A draft autosave from another tab must preserve an already published round.
    if (current.data()?.status === "published") {
      throw new Error("This round has already been published.");
    }

    transaction.set(roundRef, {
      roundNumber: round.roundNumber,
      status: round.status,
      groups: round.groups,
      unplaced: round.unplaced,
      removed: round.removed ?? [],
      lastChange: round.lastChange ?? "",
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function publishRound(surveyId, user, round) {
  const db = await database();
  const roundRef = doc(db, "surveys", surveyId, "rounds", `round-${round.roundNumber}`);

  return runTransaction(db, async (transaction) => {
    const current = await transaction.get(roundRef);

    if (current.data()?.status === "published") {
      throw new Error("This round has already been published.");
    }

    const publishedAt = serverTimestamp();
    const studentNote = round.studentNote ?? "";

    for (const group of round.groups) {
      if (!group.memberIds.length) continue;

      const groupRef = doc(db, "surveys", surveyId, "groups", `r${round.roundNumber}-${group.id}`);
      transaction.set(groupRef, {
        roundNumber: round.roundNumber,
        name: group.name,
        memberIds: group.memberIds,
        meetingSlots: group.meetingSlots ?? null,
        // Students can read their published group, while round documents stay instructor-only.
        studentNote,
        publishedBy: user.uid,
        publishedAt,
      });
    }

    // Commit the instructor note and group assignments together.
    transaction.set(roundRef, {
      roundNumber: round.roundNumber,
      status: "published",
      studentNote,
      publishedAt,
    }, { merge: true });
  });
}

// setDoc replaces any earlier request, so asking again starts a fresh one.
export async function askForHours(surveyId, uid, { suggested = [], answerBy } = {}) {
  return setDoc(doc(await database(), "surveys", surveyId, "hourRequests", uid), {
    uid,
    message: HOUR_REQUEST_MESSAGE,
    askedAt: serverTimestamp(),
    suggested,
    ...(answerBy ? { answerBy } : {}),
  });
}

export async function getBlockList(courseId, uid) {
  return getDocs(blockEntries(await database(), courseId, uid)).then(
    (snap) => snap.docs.map((d) => d.data()).sort((a, b) => (a.blockedName ?? "").localeCompare(b.blockedName ?? "")),
    (err) => { logFailure("read")(err); return []; },
  );
}

export async function addBlock(courseId, uid, entry) {
  if (!entry?.blockedUid || entry.blockedUid === uid) {
    logFailure("add")({ message: "You can't add yourself to your block list." });
    return;
  }
  await setDoc(doc(blockEntries(await database(), courseId, uid), entry.blockedUid), {
    blockedUid: entry.blockedUid,
    blockedName: entry.blockedName,
    reason: (entry.reason ?? "").trim().slice(0, 500),
    createdAt: serverTimestamp(),
    addedDuringRound: entry.addedDuringRound,
    effectiveFromRound: entry.effectiveFromRound,
  }).then(() => undefined, logFailure("add"));
}

export async function removeBlock(courseId, uid, blockedUid) {
  await deleteDoc(doc(blockEntries(await database(), courseId, uid), blockedUid)).then(() => undefined, logFailure("remove"));
}

export const firebaseGroupService = {
  getSurvey, getStudents, getResponses, getLatestRound, saveRound, publishRound, askForHours, getBlockList, addBlock, removeBlock,
};
