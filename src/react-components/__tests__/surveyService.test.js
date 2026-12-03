import { onSnapshot, setDoc } from "firebase/firestore";
import { saveHoursReply, saveResponse, watchMyHoursRequest } from "@survey/surveyService";

jest.mock("@authent/auth.js", () => ({ db: {} }));
jest.mock("firebase/firestore", () => ({
  addDoc: jest.fn(),
  collection: jest.fn(),
  doc: jest.fn((db, ...path) => path.join("/")),
  getDoc: jest.fn(),
  getDocs: jest.fn(),
  onSnapshot: jest.fn(),
  query: jest.fn(),
  serverTimestamp: jest.fn(() => "SERVER_TIME"),
  setDoc: jest.fn().mockResolvedValue(),
  updateDoc: jest.fn(),
  where: jest.fn(),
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
