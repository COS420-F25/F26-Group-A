import { getDoc, getDocs } from "firebase/firestore";
import { getResponses } from "@groups/groupService";
import { loadReflectionGroups } from "@groups/reflectionGroupsService";

jest.mock("firebase/firestore", () => ({
  collection: jest.fn((parent, ...parts) => {
    const prefix = typeof parent === "string" ? [parent] : [];
    return [...prefix, ...parts].join("/");
  }),
  doc: jest.fn((_db, ...parts) => parts.join("/")),
  where: jest.fn((field, operator, value) => ({ field, operator, value })),
  query: jest.fn((path, filter) => ({ path, filter })),
  getDocs: jest.fn(),
  getDoc: jest.fn(),
}));
jest.mock("@authent/auth.js", () => ({ db: {} }));
jest.mock("@groups/groupService", () => ({ getResponses: jest.fn() }));

const instructor = "teacher";
const surveyId = "survey-2";
const timestamp = (milliseconds) => ({ toMillis: () => milliseconds });
const survey = {
  createdBy: instructor,
  title: "COS 420",
  questions: [{ id: "availability", type: "availability" }],
};
const published = {
  roundNumber: 1,
  status: "published",
  publishedAt: timestamp(20),
  studentNote: "Welcome to the group",
};
const profiles = {
  "users/jack": { displayName: "Jack Doe" },
  "users/maya": { displayName: "Maya Chen" },
};
const storedGroup = {
  roundNumber: 1,
  name: "Group 2",
  memberIds: ["jack", "maya"],
  meetingSlots: [{ slot: "Thu-17", ifNeeded: false }],
};

function useRecords(records, userProfiles = profiles) {
  getDocs.mockImplementation(async ({ path, filter }) => ({
    docs: Object.entries(records[path] ?? {})
      .filter(([, value]) => value[filter.field] === filter.value)
      .map(([id, value]) => ({ id, ref: `${path}/${id}`, data: () => value })),
  }));
  getDoc.mockImplementation(async (path) => ({
    id: path.split("/").at(-1),
    exists: () => Object.hasOwn(userProfiles, path),
    data: () => userProfiles[path],
  }));
}

const response = (uid, available, ifNeeded = []) => ({
  uid,
  name: uid === "jack" ? "Jack Doe" : "Maya Chen",
  answers: { availability: { available, ifNeeded } },
});

beforeEach(() => {
  jest.clearAllMocks();
  getResponses.mockResolvedValue([]);
});

describe("published round lookup", () => {
  test("selects the latest published round owned by the instructor and skips drafts", async () => {
    useRecords({
      surveys: {
        "survey-1": { ...survey, title: "Older survey" },
        [surveyId]: survey,
        other: { ...survey, createdBy: "another-instructor" },
      },
      "surveys/survey-1/rounds": {
        "round-8": { ...published, roundNumber: 8, publishedAt: timestamp(10) },
      },
      "surveys/survey-2/rounds": {
        "round-1": published,
        "round-2": { ...published, roundNumber: 2, status: "draft", publishedAt: timestamp(30) },
      },
      "surveys/other/rounds": {
        "round-1": { ...published, publishedAt: timestamp(40) },
      },
      "surveys/survey-2/groups": {
        "r1-g2": storedGroup,
        "r2-g1": { ...storedGroup, roundNumber: 2, name: "Draft group" },
      },
    });

    const round = await loadReflectionGroups(instructor);
    expect(round).toMatchObject({ surveyId, surveyTitle: "COS 420", roundNumber: 1 });
    expect(round.groups.map(({ id }) => id)).toEqual(["r1-g2"]);
    expect(getDocs).not.toHaveBeenCalledWith(expect.objectContaining({ path: "surveys/other/rounds" }));
  });

  test("returns the stored note and meeting options without rereading survey responses", async () => {
    useRecords({
      surveys: { [surveyId]: survey },
      "surveys/survey-2/rounds": { "round-1": published },
      "surveys/survey-2/groups": { "r1-g2": storedGroup },
    });

    const round = await loadReflectionGroups(instructor);
    expect(round.studentNote).toBe("Welcome to the group");
    expect(round.groups[0]).toEqual({
      id: "r1-g2",
      name: "Group 2",
      members: [{ uid: "jack", name: "Jack Doe" }, { uid: "maya", name: "Maya Chen" }],
      meetingSlots: [{ slot: "Thu-17", ifNeeded: false }],
      usesCurrentAvailability: false,
    });
    expect(getResponses).not.toHaveBeenCalled();
  });

  test("returns an empty state when the instructor only has drafts", async () => {
    useRecords({
      surveys: { [surveyId]: survey },
      "surveys/survey-2/rounds": { "round-1": { ...published, status: "draft" } },
    });

    await expect(loadReflectionGroups(instructor)).resolves.toBeNull();
    expect(getDoc).not.toHaveBeenCalled();
    expect(getResponses).not.toHaveBeenCalled();
  });
});

describe("older published rounds", () => {
  beforeEach(() => {
    useRecords({
      surveys: { [surveyId]: survey },
      "surveys/survey-2/rounds": { "round-3": { status: "published" } },
      "surveys/survey-2/groups": {
        "r3-g2": { roundNumber: 3, name: "Group 2", memberIds: ["jack", "maya"] },
      },
    });
  });

  test.each([
    {
      label: "shared if-needed availability",
      responses: [response("jack", ["Thu-17"]), response("maya", [], ["Thu-17"])],
      slots: [{ slot: "Thu-17", ifNeeded: true }],
      usesCurrentAvailability: true,
    },
    {
      label: "no shared availability",
      responses: [response("jack", ["Thu-17"]), response("maya", ["Mon-18"])],
      slots: [],
      usesCurrentAvailability: true,
    },
    {
      label: "a missing survey response",
      responses: [response("jack", ["Thu-17"])],
      slots: null,
      usesCurrentAvailability: false,
    },
  ])("handles $label for a round without saved meeting options", async ({ responses, slots, usesCurrentAvailability }) => {
    getResponses.mockResolvedValue(responses);

    const round = await loadReflectionGroups(instructor);
    expect(round.roundNumber).toBe(3);
    expect(round.studentNote).toBe("");
    expect(round.groups[0]).toMatchObject({ meetingSlots: slots, usesCurrentAvailability });
    expect(getResponses).toHaveBeenCalledTimes(1);
    expect(getResponses).toHaveBeenCalledWith(surveyId);
  });
});
