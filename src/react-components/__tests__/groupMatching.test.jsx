import { matchSurveyResponses } from "@groups/groupMatching.js";

test("groups four students who share two weekly slots", () => {
  const survey = { questions: [{ id: "weekly-schedule", type: "availability" }] };
  const responses = ["ava", "ben", "cam", "dev", "eli", "fin"].map((uid) => {
    const available = uid === "eli" ? ["Tue-18", "Tue-19"] : ["Wed-18", "Mon-18"];
    return { uid, answers: { "weekly-schedule": { available: uid === "fin" ? [] : available } } };
  });

  expect(matchSurveyResponses(survey, responses)).toEqual({
    groups: [{
      memberUids: ["ava", "ben", "cam", "dev"],
      availableSlots: ["Mon-18", "Wed-18"],
    }],
    unplaced: [
      { uid: "eli", reason: "no-compatible-placement-found" },
      { uid: "fin", reason: "no-usable-availability" },
    ],
  });
});

const survey = { questions: [{ id: "avail", type: "availability" }] };

test("an availability answer saved as a plain array is read", () => {
  const responses = ["ava", "ben", "cam"].map((uid) => ({ uid, answers: { avail: ["Wed-18", "Mon-18"] } }));
  expect(matchSurveyResponses(survey, responses)).toEqual({
    groups: [{ memberUids: ["ava", "ben", "cam"], availableSlots: ["Mon-18", "Wed-18"] }],
    unplaced: [],
  });
});

test("with only two compatible students nobody is placed", () => {
  const responses = [
    { uid: "ava", answers: { avail: { available: ["Mon-18", "Wed-18"] } } },
    { uid: "ben", answers: { avail: { available: ["Mon-18", "Wed-18"] } } },
    { uid: "cam", answers: { avail: { available: ["Fri-09"] } } },
  ];
  expect(matchSurveyResponses(survey, responses)).toEqual({
    groups: [],
    unplaced: [
      { uid: "ava", reason: "no-compatible-placement-found" },
      { uid: "ben", reason: "no-compatible-placement-found" },
      { uid: "cam", reason: "no-compatible-placement-found" },
    ],
  });
});

test("a single student with plenty of hours is still not placed alone", () => {
  const responses = [{ uid: "ava", answers: { avail: ["Mon-18", "Tue-18", "Wed-18"] } }];
  expect(matchSurveyResponses(survey, responses)).toEqual({
    groups: [],
    unplaced: [{ uid: "ava", reason: "no-compatible-placement-found" }],
  });
});

test("a survey with no availability question puts everyone in unplaced", () => {
  const noAvailability = { questions: [{ id: "q1", type: "text" }] };
  const responses = ["ava", "ben", "cam"].map((uid) => ({ uid, answers: { q1: "hi", avail: ["Mon-18", "Wed-18"] } }));
  expect(matchSurveyResponses(noAvailability, responses)).toEqual({
    groups: [],
    unplaced: ["ava", "ben", "cam"].map((uid) => ({ uid, reason: "no-usable-availability" })),
  });
});

test("a survey with no questions list and a response with no answers do not throw", () => {
  expect(matchSurveyResponses({}, [{ uid: "ava" }])).toEqual({
    groups: [],
    unplaced: [{ uid: "ava", reason: "no-usable-availability" }],
  });
  expect(matchSurveyResponses(survey, [{ uid: "ben" }]).unplaced).toEqual([
    { uid: "ben", reason: "no-usable-availability" },
  ]);
});

test("duplicate slots in the first answer are not counted twice toward the two-slot minimum", () => {
  const responses = ["ava", "ben", "cam"].map((uid) => ({ uid, answers: { avail: ["Mon-18", "Mon-18"] } }));
  const result = matchSurveyResponses(survey, responses);
  expect(result.groups).toEqual([]);
  expect(result.unplaced.map((u) => u.reason)).toEqual(Array(3).fill("no-compatible-placement-found"));
});

test("a later student who shares fewer than two of the group's slots is skipped, not merged", () => {
  const responses = [
    { uid: "ava", answers: { avail: ["Mon-18", "Tue-18", "Wed-18"] } },
    { uid: "ben", answers: { avail: ["Mon-18", "Fri-09"] } },
    { uid: "cam", answers: { avail: ["Mon-18", "Tue-18"] } },
    { uid: "dev", answers: { avail: ["Tue-18", "Wed-18", "Mon-18"] } },
  ];
  expect(matchSurveyResponses(survey, responses)).toEqual({
    groups: [{ memberUids: ["ava", "cam", "dev"], availableSlots: ["Mon-18", "Tue-18"] }],
    unplaced: [{ uid: "ben", reason: "no-compatible-placement-found" }],
  });
});
