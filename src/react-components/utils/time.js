// Turns the three date shapes this app meets (ISO string, Firestore Timestamp,
// plain { seconds }) into milliseconds. Returns 0 when there is no date.
export function toMillis(value) {
  if (!value) return 0;
  if (typeof value === "string") return Date.parse(value);
  if (value.toMillis) return value.toMillis();
  if (!value.seconds) return 0;
  return value.seconds * 1000 + Math.floor((value.nanoseconds ?? 0) / 1e6);
}

// "2026-11-13" -> "Fri, Nov 13". The date is a calendar day with no time zone,
// so it is formatted in UTC and reads the same on every machine.
export function answerByLabel(answerBy) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(answerBy ?? "");
  if (!match) return "";
  const day = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return day.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}
