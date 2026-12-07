// End-to-end check: a block list saved in a survey response keeps students apart in matching.
// Claude Opus 5.5 was used to generate some parts of this file.
import { getPublishWarnings, matchGroups, studentsFromSurvey } from "@groups/groupRounds.js";

const survey = {
  questions: [
    { id: "availability", type: "availability" },
    { id: "blocklist", type: "blocklist" },
  ],
};

const times = ["Mon-17", "Tue-17", "Wed-17"];
const roster = [
  { uid: "ann", name: "Ann" },
  { uid: "ben", name: "Ben" },
  { uid: "cal", name: "Cal" },
  { uid: "dee", name: "Dee" },
];
const response = (uid, blocklist = []) => ({
  uid,
  name: roster.find((p) => p.uid === uid).name,
  answers: { availability: { available: times, ifNeeded: [] }, blocklist },
});

const groupOf = (groups, uid) => groups.find((g) => g.memberIds.includes(uid))?.id;

test("a student on someone's block list is never placed in their group", () => {
  const students = studentsFromSurvey(survey, roster, [
    response("ann", ["ben"]),
    response("ben"),
    response("cal"),
    response("dee"),
  ]);

  const { groups } = matchGroups(students, { groupSize: 2 });

  expect(groupOf(groups, "ann")).toBeDefined();
  expect(groupOf(groups, "ann")).not.toBe(groupOf(groups, "ben"));
});

test("the block applies even when only the other student listed it", () => {
  const students = studentsFromSurvey(survey, roster, [
    response("ann"),
    response("ben", ["ann"]),
    response("cal"),
    response("dee"),
  ]);

  const { groups } = matchGroups(students, { groupSize: 2 });

  expect(groupOf(groups, "ann")).not.toBe(groupOf(groups, "ben"));
});

test("publishing is blocked if the instructor puts blocked students together", () => {
  const students = studentsFromSurvey(survey, roster, [response("ann", ["ben"]), response("ben")]);
  const byId = Object.fromEntries(students.map((s) => [s.uid, s]));
  const groups = [{ id: "g1", name: "Group 1", memberIds: ["ann", "ben"], reviewed: true }];

  const { blockers } = getPublishWarnings(groups, byId);

  expect(blockers).toHaveLength(1);
});
