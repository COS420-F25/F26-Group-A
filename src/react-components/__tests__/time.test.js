import { answerByLabel, toMillis } from "@utils/time";

describe("answerByLabel", () => {
  test("a stored date reads as weekday, month and day", () => {
    expect(answerByLabel("2026-11-13")).toBe("Fri, Nov 13");
  });

  test("a missing or malformed date gives an empty label", () => {
    expect(answerByLabel(undefined)).toBe("");
    expect(answerByLabel("next week")).toBe("");
  });
});

describe("toMillis", () => {
  test("no date is zero", () => {
    expect(toMillis(null)).toBe(0);
  });
});
