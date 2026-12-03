// Runs against the Firestore emulator: npm run test:rules
// These tests load firestore.rules from the repo, so they check the file, not what is deployed.
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import firebase from "firebase/compat/app";
import "firebase/compat/firestore";

const now = () => firebase.firestore.FieldValue.serverTimestamp();
const askedAt = firebase.firestore.Timestamp.fromMillis(Date.UTC(2026, 10, 6, 15));

let env;

const responseOf = (uid, extra = {}) => ({
  uid,
  name: "John Smith",
  email: "john@example.edu",
  answers: { availability: { available: ["Mon-17", "Mon-18"], ifNeeded: ["Thu-19"] } },
  updatedAt: now(),
  ...extra,
});

const asJohn = () => env.authenticatedContext("john").firestore();
const johnsResponse = (surveyId) => asJohn().doc(`surveys/${surveyId}/responses/john`);

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-studybuddies",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (admin) => {
    const db = admin.firestore();
    await db.doc("users/john").set({ role: "student" });
    await db.doc("users/jane").set({ role: "student" });
    await db.doc("users/prof").set({ role: "instructor" });
    await db.doc("surveys/open").set({ status: "open", createdBy: "prof" });
    await db.doc("surveys/closed").set({ status: "closed", createdBy: "prof" });
  });
});

test("a student can save a response with no hours reply, as before", async () => {
  await assertSucceeds(johnsResponse("open").set(responseOf("john")));
});

test.each(["added", "ownTime", "instructorDecides"])(
  "a student can save the hours reply '%s' on an open survey",
  async (choice) => {
    await assertSucceeds(johnsResponse("open").set(responseOf("john", { hoursReply: { choice, forAskedAt: askedAt } })));
  },
);

test("a student cannot save an hours reply with a choice that is not listed", async () => {
  await assertFails(johnsResponse("open").set(responseOf("john", { hoursReply: { choice: "maybe", forAskedAt: askedAt } })));
});

test("a student cannot put extra fields inside the hours reply", async () => {
  const hoursReply = { choice: "added", forAskedAt: askedAt, note: "please put me with Jane" };
  await assertFails(johnsResponse("open").set(responseOf("john", { hoursReply })));
});

test("a student cannot save an hours reply that does not name the request it answers", async () => {
  await assertFails(johnsResponse("open").set(responseOf("john", { hoursReply: { choice: "added" } })));
});

test("a student cannot save an hours reply whose forAskedAt is not a timestamp", async () => {
  const hoursReply = { choice: "added", forAskedAt: "2026-11-06" };
  await assertFails(johnsResponse("open").set(responseOf("john", { hoursReply })));
});

test("a first save with mergeFields creates the response", async () => {
  await assertSucceeds(
    johnsResponse("open").set(responseOf("john"), { mergeFields: ["uid", "name", "email", "answers", "updatedAt"] }),
  );
});

test("a student cannot save an hours reply that is not a map", async () => {
  await assertFails(johnsResponse("open").set(responseOf("john", { hoursReply: "added" })));
});

test("a student cannot save an hours reply while the survey is closed", async () => {
  await assertFails(johnsResponse("closed").set(responseOf("john", { hoursReply: { choice: "added", forAskedAt: askedAt } })));
});

test("a student cannot write another student's response", async () => {
  const janesResponse = asJohn().doc("surveys/open/responses/jane");
  await assertFails(janesResponse.set(responseOf("jane", { hoursReply: { choice: "added", forAskedAt: askedAt } })));
});

test("saving the survey again with mergeFields keeps the earlier hours reply", async () => {
  await johnsResponse("open").set(responseOf("john", { hoursReply: { choice: "ownTime", forAskedAt: askedAt } }));
  await assertSucceeds(
    johnsResponse("open").set(responseOf("john"), { mergeFields: ["uid", "name", "email", "answers", "updatedAt"] }),
  );
  const saved = await johnsResponse("open").get();
  expect(saved.data().hoursReply.choice).toBe("ownTime");
});

test("a student still cannot write their own hours request", async () => {
  await assertFails(asJohn().doc("surveys/open/hourRequests/john").set({ uid: "john", reply: "added" }));
});
