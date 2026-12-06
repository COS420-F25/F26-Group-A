// Tests for the read helpers and askForHours on GroupService.
import { getDoc, getDocs, setDoc } from "firebase/firestore";
import { askForHours, getLatestRound, getResponses, getSurvey } from "@groups/groupService";
import { HOUR_REQUEST_MESSAGE } from "@groups/groupRounds";

jest.mock("firebase/firestore", () => ({
  collection: jest.fn((db, ...path) => path.join("/")),
  doc: jest.fn((db, ...path) => path.join("/")),
  getDoc: jest.fn(),
  getDocs: jest.fn(),
  setDoc: jest.fn().mockResolvedValue(),
  deleteDoc: jest.fn(),
  runTransaction: jest.fn(),
  serverTimestamp: jest.fn(() => "SERVER_TIME"),
}));
jest.mock("@authent/auth.js", () => ({ db: {} }));
jest.mock("@survey/surveyService", () => ({ getStudents: jest.fn() }));

const snapOf = (items) => ({ docs: items.map((data) => ({ data: () => data })) });

beforeEach(() => jest.clearAllMocks());

describe("getSurvey", () => {
  test("returns the survey with its id when it exists", async () => {
    getDoc.mockResolvedValue({ exists: () => true, id: "s1", data: () => ({ title: "Groups" }) });
    await expect(getSurvey("s1")).resolves.toEqual({ id: "s1", title: "Groups" });
    expect(getDoc).toHaveBeenCalledWith("surveys/s1");
  });

  test("returns null when the survey is missing", async () => {
    getDoc.mockResolvedValue({ exists: () => false });
    await expect(getSurvey("s1")).resolves.toBeNull();
  });
});

test("getResponses returns each response's data", async () => {
  getDocs.mockResolvedValue(snapOf([{ uid: "a" }, { uid: "b" }]));
  await expect(getResponses("s1")).resolves.toEqual([{ uid: "a" }, { uid: "b" }]);
  expect(getDocs).toHaveBeenCalledWith("surveys/s1/responses");
});

describe("getLatestRound", () => {
  test("returns the round with the highest number whatever the order", async () => {
    getDocs.mockResolvedValue(snapOf([{ roundNumber: 2 }, { roundNumber: 3 }, { roundNumber: 1 }]));
    await expect(getLatestRound("s1")).resolves.toEqual({ roundNumber: 3 });
    expect(getDocs).toHaveBeenCalledWith("surveys/s1/rounds");
  });

  test("returns null when there are no rounds", async () => {
    getDocs.mockResolvedValue(snapOf([]));
    await expect(getLatestRound("s1")).resolves.toBeNull();
  });
});

describe("askForHours", () => {
  test("writes the request with suggested hours and an answer-by date", async () => {
    await askForHours("s1", "john", { suggested: ["Mon-17"], answerBy: "2026-12-10" });
    expect(setDoc).toHaveBeenCalledWith("surveys/s1/hourRequests/john", {
      uid: "john",
      message: HOUR_REQUEST_MESSAGE,
      askedAt: "SERVER_TIME",
      suggested: ["Mon-17"],
      answerBy: "2026-12-10",
    });
  });

  test("leaves out answerBy when it is not given", async () => {
    await askForHours("s1", "john", { suggested: ["Tue-9"] });
    const data = setDoc.mock.calls[0][1];
    expect(data).not.toHaveProperty("answerBy");
    expect(data.suggested).toEqual(["Tue-9"]);
  });

  test("defaults suggested to an empty list when no options are given", async () => {
    await askForHours("s1", "john");
    expect(setDoc.mock.calls[0][1]).toEqual({
      uid: "john",
      message: HOUR_REQUEST_MESSAGE,
      askedAt: "SERVER_TIME",
      suggested: [],
    });
  });
});
