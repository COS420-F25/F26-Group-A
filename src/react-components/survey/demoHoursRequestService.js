import { applyPreset } from "@groups/groupMatchingRound";
import { HOUR_REQUEST_MESSAGE } from "@groups/groupRounds";

// Sample data for the hours request demo page. It is the mockup's data:
// Mon 5 and 6 PM available, Thu 7 PM if needed, Wed 6 and 7 PM suggested.
export const DEMO_STUDENT = { uid: "john-smith", email: "john-smith@example.edu" };
export const DEMO_PROFILE = { role: "student", displayName: "John Smith" };

const copy = (value) => JSON.parse(JSON.stringify(value));

export function createDemoHoursRequestService({ surveyStatus = "open" } = {}) {
  const survey = {
    id: "demo",
    title: "Week 1 reflection groups",
    status: surveyStatus,
    questions: [{ id: "availability", type: "availability", label: "Availability", required: true }],
    targetStudentUids: [],
    startHour: 8,
    endHour: 22,
    offeredWindows: applyPreset("weekdayEvenings"),
  };
  const request = {
    uid: DEMO_STUDENT.uid,
    message: HOUR_REQUEST_MESSAGE,
    askedAt: "2026-11-06T15:00:00Z",
    suggested: ["Wed-18", "Wed-19"],
    answerBy: "2026-11-13",
  };
  let response = {
    uid: DEMO_STUDENT.uid,
    name: DEMO_PROFILE.displayName,
    email: DEMO_STUDENT.email,
    answers: { availability: { available: ["Mon-17", "Mon-18"], ifNeeded: ["Thu-19"] } },
  };

  return {
    survey,
    request,
    watchAllSurveys: (onData) => { onData([copy(survey)]); return () => {}; },
    watchMyHoursRequest: (surveyId, uid, onData) => { onData(copy(request)); return () => {}; },
    getMyResponse: async () => copy(response),
    saveResponse: async (surveyId, user, profile, answers) => { response = { ...response, answers: copy(answers) }; },
    saveHoursReply: async (surveyId, user, profile, answers, hoursReply) => {
      response = { ...response, answers: copy(answers), hoursReply: copy(hoursReply) };
    },
  };
}
