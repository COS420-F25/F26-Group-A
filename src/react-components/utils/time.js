// Turns the three date shapes this app meets (ISO string, Firestore Timestamp,
// plain { seconds }) into milliseconds. Returns 0 when there is no date.
export function toMillis(value) {
  if (!value) return 0;
  if (typeof value === "string") return Date.parse(value);
  if (value.toMillis) return value.toMillis();
  return value.seconds ? value.seconds * 1000 : 0;
}
