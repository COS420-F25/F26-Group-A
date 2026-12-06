import { addDoc, getDoc, getDocs, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import {
  getMyResponse,
  getStudents,
  saveHoursReply,
  saveResponse,
  sendSurvey,
  setSurveyStatus,
  watchAllSurveys,
  watchMyHoursRequest,
  watchMySurveys,
  watchOpenSurveys,
  watchResponses,
} from "@survey/surveyService";

jest.mock("@authent/auth.js", () => ({ db: {} }));
jest.mock("firebase/firestore", () => ({
  addDoc: jest.fn(),
  collection: jest.fn((db, ...path) => path.join("/")),
  doc: jest.fn((db, ...path) => path.join("/")),
  getDoc: jest.fn(),
  getDocs: jest.fn(),
  onSnapshot: jest.fn(),
  query: jest.fn((c, ...filters) => ({ c, filters })),
  serverTimestamp: jest.fn(() => "SERVER_TIME"),
  setDoc: jest.fn().mockResolvedValue(),
  updateDoc: jest.fn(),
  where: jest.fn((f, op, v) => ({ f, op, v })),
}));

const user = { uid: "john", email: "john@x.edu" };
const profile = { displayName: "John Smith" };
const answers = { availability: { available: ["Mon-17"], ifNeeded: [] } };

beforeEach(() => jest.clearAllMocks());

test("saving the survey again writes only the survey fields, so an earlier hours reply is kept", async () => {
  await saveResponse("s1", user, profile, answers);

  const [path, data, options] = setDoc.mock.calls[0];
  expect(path).toBe("surveys/s1/responses/john");
  expect(data).toEqual({ uid: "john", name: "John Smith", email: "john@x.edu", answers, updatedAt: "SERVER_TIME" });
  expect(options).toEqual({ mergeFields: ["uid", "name", "email", "answers", "updatedAt"] });
});

test("saving an hours reply writes the answers and the reply in one write", async () => {
  const hoursReply = { choice: "added", forAskedAt: { seconds: 100 } };
  await saveHoursReply("s1", user, profile, answers, hoursReply);

  expect(setDoc).toHaveBeenCalledTimes(1);
  const [path, data] = setDoc.mock.calls[0];
  expect(path).toBe("surveys/s1/responses/john");
  expect(data).toEqual({ uid: "john", name: "John Smith", email: "john@x.edu", answers, hoursReply, updatedAt: "SERVER_TIME" });
});

test("watching my hours request gives the request, or null when there is none", () => {
  const seen = [];
  watchMyHoursRequest("s1", "john", (request) => seen.push(request));

  const [path, onNext] = onSnapshot.mock.calls[0];
  expect(path).toBe("surveys/s1/hourRequests/john");
  onNext({ exists: () => true, data: () => ({ uid: "john", message: "Can you add an hour or two?" }) });
  onNext({ exists: () => false });
  expect(seen).toEqual([{ uid: "john", message: "Can you add an hour or two?" }, null]);
});

const snapOf = (docs) => ({ docs: docs.map(({ id, ...data }) => ({ id, data: () => data })) });

describe("sendSurvey", () => {
  test("trims text, defaults targets, opens the survey and returns the new id", async () => {
    addDoc.mockResolvedValue({ id: "new-survey" });
    const questions = [{ id: "interests" }];

    const id = await sendSurvey(user, {
      title: "  Project groups  ",
      description: "  Pick your hours  ",
      questions,
      startHour: 9,
      endHour: 17,
    });

    expect(id).toBe("new-survey");
    const [path, data] = addDoc.mock.calls[0];
    expect(path).toBe("surveys");
    expect(data).toEqual({
      title: "Project groups",
      description: "Pick your hours",
      questions,
      targetStudentUids: [],
      startHour: 9,
      endHour: 17,
      status: "open",
      createdBy: "john",
      createdAt: "SERVER_TIME",
    });
  });

  test("keeps the given target students", async () => {
    addDoc.mockResolvedValue({ id: "s2" });
    await sendSurvey(user, { title: "t", description: "d", questions: [], targetStudentUids: ["a", "b"] });
    expect(addDoc.mock.calls[0][1].targetStudentUids).toEqual(["a", "b"]);
  });
});

test("setSurveyStatus updates the survey status", async () => {
  updateDoc.mockResolvedValue();
  await setSurveyStatus("s1", "closed");
  expect(updateDoc).toHaveBeenCalledWith("surveys/s1", { status: "closed" });
});

test("watchResponses sorts responses by name, treating a missing name as empty, and passes onError", () => {
  const onData = jest.fn();
  const onError = jest.fn();
  watchResponses("s1", onData, onError);

  const [path, onNext, errorHandler] = onSnapshot.mock.calls[0];
  expect(path).toBe("surveys/s1/responses");
  expect(errorHandler).toBe(onError);
  onNext(snapOf([{ id: "1", name: "Zed" }, { id: "2" }, { id: "3", name: "Amy" }]));
  expect(onData.mock.calls[0][0].map((r) => r.name)).toEqual([undefined, "Amy", "Zed"]);
});

test("getStudents queries students and maps name, email and uid, sorted by name", async () => {
  getDocs.mockResolvedValue(
    snapOf([
      { id: "u1", displayName: "Zoe", email: "zoe@x.edu" },
      { id: "u2", email: "bob@x.edu" },
      { id: "u3" },
      { id: "u4", displayName: "Al" },
    ]),
  );

  const students = await getStudents();

  expect(getDocs).toHaveBeenCalledWith({ c: "users", filters: [{ f: "role", op: "==", v: "student" }] });
  expect(students).toEqual([
    { uid: "u3", name: "", email: "" },
    { uid: "u4", name: "Al", email: "" },
    { uid: "u2", name: "bob@x.edu", email: "bob@x.edu" },
    { uid: "u1", name: "Zoe", email: "zoe@x.edu" },
  ]);
});

describe("getMyResponse", () => {
  test("returns the response data when it exists", async () => {
    getDoc.mockResolvedValue({ exists: () => true, data: () => ({ uid: "john" }) });
    await expect(getMyResponse("s1", "john")).resolves.toEqual({ uid: "john" });
    expect(getDoc).toHaveBeenCalledWith("surveys/s1/responses/john");
  });

  test("returns null when there is no response", async () => {
    getDoc.mockResolvedValue({ exists: () => false });
    await expect(getMyResponse("s1", "john")).resolves.toBeNull();
  });
});

describe("survey watchers", () => {
  test("watchMySurveys queries by creator and sorts newest first with ids", () => {
    const onData = jest.fn();
    const onError = jest.fn();
    watchMySurveys("prof", onData, onError);

    const [q, onNext, errorHandler] = onSnapshot.mock.calls[0];
    expect(q).toEqual({ c: "surveys", filters: [{ f: "createdBy", op: "==", v: "prof" }] });
    expect(errorHandler).toBe(onError);
    onNext(
      snapOf([
        { id: "old", createdAt: { seconds: 100 } },
        { id: "new", createdAt: { seconds: 300 } },
        { id: "mid", createdAt: { seconds: 200 } },
      ]),
    );
    expect(onData.mock.calls[0][0]).toEqual([
      { id: "new", createdAt: { seconds: 300 } },
      { id: "mid", createdAt: { seconds: 200 } },
      { id: "old", createdAt: { seconds: 100 } },
    ]);
  });

  test("watchOpenSurveys queries open surveys and passes onError", () => {
    const onError = jest.fn();
    watchOpenSurveys(jest.fn(), onError);

    const [q, , errorHandler] = onSnapshot.mock.calls[0];
    expect(q).toEqual({ c: "surveys", filters: [{ f: "status", op: "==", v: "open" }] });
    expect(errorHandler).toBe(onError);
  });

  test("watchAllSurveys reads every survey and puts ones without createdAt first", () => {
    const onData = jest.fn();
    const onError = jest.fn();
    watchAllSurveys(onData, onError);

    const [path, onNext, errorHandler] = onSnapshot.mock.calls[0];
    expect(path).toBe("surveys");
    expect(errorHandler).toBe(onError);
    onNext(snapOf([{ id: "a", createdAt: { seconds: 50 } }, { id: "pending" }, { id: "b", createdAt: { seconds: 90 } }]));
    expect(onData.mock.calls[0][0].map((s) => s.id)).toEqual(["pending", "b", "a"]);
  });

  test("watchMyHoursRequest passes onError", () => {
    const onError = jest.fn();
    watchMyHoursRequest("s1", "john", jest.fn(), onError);
    expect(onSnapshot.mock.calls[0][2]).toBe(onError);
  });
});
