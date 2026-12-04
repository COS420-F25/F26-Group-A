import { runTransaction, serverTimestamp } from "firebase/firestore";
import { db } from "@authent/auth.js";
import { publishRound, saveRound } from "@groups/groupService";

jest.mock("firebase/firestore", () => ({
  doc: jest.fn((_db, ...parts) => parts.join("/")),
  runTransaction: jest.fn(),
  serverTimestamp: jest.fn(),
}));
jest.mock("@authent/auth.js", () => ({ db: {} }));
jest.mock("@survey/surveyService", () => ({ getStudents: jest.fn() }));

const instructor = { uid: "prof" };
const surveyId = "survey-1";
const roundPath = "surveys/survey-1/rounds/round-2";
const groupPath = "surveys/survey-1/groups/r2-g1";
const timestamp = { kind: "server-timestamp" };
const group = {
  id: "g1",
  name: "Group 1",
  memberIds: ["jack", "maya"],
  meetingSlots: [{ slot: "Thu-17", ifNeeded: true }],
};
const draft = {
  roundNumber: 2,
  status: "draft",
  groups: [group],
  unplaced: [],
  studentNote: "Welcome to the group",
};
const transaction = { get: jest.fn(), set: jest.fn() };

function useCurrentRound(data) {
  transaction.get.mockResolvedValue({ data: () => data });
}

beforeEach(() => {
  jest.clearAllMocks();
  useCurrentRound({ status: "draft" });
  runTransaction.mockImplementation(async (_db, write) => write(transaction));
  serverTimestamp.mockReturnValue(timestamp);
});

describe("published group writes", () => {
  test("uses one transaction to save the roster, meeting options, and note together", async () => {
    await publishRound(surveyId, instructor, draft);

    expect(runTransaction).toHaveBeenCalledTimes(1);
    expect(runTransaction).toHaveBeenCalledWith(db, expect.any(Function));
    expect(transaction.get).toHaveBeenCalledWith(roundPath);
    expect(transaction.get.mock.invocationCallOrder[0]).toBeLessThan(transaction.set.mock.invocationCallOrder[0]);
    expect(transaction.set).toHaveBeenNthCalledWith(1, groupPath, {
      roundNumber: 2,
      name: "Group 1",
      memberIds: ["jack", "maya"],
      meetingSlots: [{ slot: "Thu-17", ifNeeded: true }],
      studentNote: "Welcome to the group",
      publishedBy: "prof",
      publishedAt: timestamp,
    });
    expect(transaction.set).toHaveBeenNthCalledWith(2, roundPath, {
      roundNumber: 2,
      status: "published",
      studentNote: "Welcome to the group",
      publishedAt: timestamp,
    }, { merge: true });
  });

  test("skips empty groups and excludes draft-only details from published assignments", async () => {
    await publishRound(surveyId, instructor, {
      ...draft,
      groups: [
        { ...group, reviewed: true, blockList: ["private-uid"], answers: { availability: [] } },
        { id: "empty", name: "Empty group", memberIds: [] },
      ],
    });

    expect(transaction.set.mock.calls.map(([path]) => path)).toEqual([groupPath, roundPath]);
    const [, assignment] = transaction.set.mock.calls[0];
    expect(assignment).not.toHaveProperty("reviewed");
    expect(assignment).not.toHaveProperty("blockList");
    expect(assignment).not.toHaveProperty("answers");
  });

  test.each([
    { label: "self-scheduling", meetingSlots: [], savedSlots: [] },
    { label: "unavailable", meetingSlots: null, savedSlots: null },
    { label: "legacy", meetingSlots: undefined, savedSlots: null },
  ])("stores $label meeting options correctly with an optional note", async ({ meetingSlots, savedSlots }) => {
    await publishRound(surveyId, instructor, {
      ...draft,
      studentNote: undefined,
      groups: [{ ...group, meetingSlots }],
    });

    expect(transaction.set).toHaveBeenCalledWith(
      groupPath,
      expect.objectContaining({ meetingSlots: savedSlots, studentNote: "" }),
    );
    expect(transaction.set).toHaveBeenCalledWith(
      roundPath,
      expect.objectContaining({ studentNote: "" }),
      { merge: true },
    );
  });
});

describe("publication safeguards", () => {
  test("rejects a second publication of the same round before writing", async () => {
    useCurrentRound({ status: "published" });

    await expect(publishRound(surveyId, instructor, draft)).rejects.toThrow("already been published");
    expect(transaction.set).not.toHaveBeenCalled();
  });

  test("rejects a stale draft autosave before overwriting a published round", async () => {
    useCurrentRound({ status: "published", studentNote: "Original note" });

    await expect(saveRound(surveyId, instructor, draft)).rejects.toThrow("already been published");
    expect(transaction.set).not.toHaveBeenCalled();
  });

  test("allows a draft to be saved when the round document does not exist yet", async () => {
    useCurrentRound(undefined);

    await saveRound(surveyId, instructor, draft);
    expect(transaction.set).toHaveBeenCalledWith(roundPath, expect.objectContaining({
      status: "draft",
      groups: draft.groups,
      updatedBy: "prof",
    }));
  });

  test("passes a rejected transaction back to the caller", async () => {
    runTransaction.mockRejectedValueOnce(new Error("connection lost"));

    await expect(publishRound(surveyId, instructor, draft)).rejects.toThrow("connection lost");
    expect(transaction.set).not.toHaveBeenCalled();
  });
});
