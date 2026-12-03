// Turns the three date shapes this app meets (ISO string, Firestore Timestamp,
// plain { seconds }) into milliseconds. Returns 0 when there is no date.
export function toMillis(value) {
  if (!value) return 0;
  if (typeof value === "string") return Date.parse(value);
  if (value.toMillis) return value.toMillis();
  if (!value.seconds) return 0;
  return value.seconds * 1000 + Math.floor((value.nanoseconds ?? 0) / 1e6);
}
