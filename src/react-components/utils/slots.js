export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const slotId = (day, hour) => `${day}-${String(hour).padStart(2, "0")}`;

export function hourLabel(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return "12 AM";
  if (h < 12) return `${h} AM`;
  if (h === 12) return "12 PM";
  return `${h - 12} PM`;
}

export function sortSlots(slots) {
  const rank = (slot) => {
    const [day, hour] = slot.split("-");
    return DAYS.indexOf(day) * 100 + Number(hour);
  };
  return [...slots].sort((a, b) => rank(a) - rank(b));
}

export const formatRange = (from, to) => `${hourLabel(from)} to ${hourLabel(to)}`;

export function summarizeSlots(slots) {
  const byDay = new Map();
  for (const slot of slots) {
    const [day, hour] = slot.split("-");
    if (!DAYS.includes(day)) continue;
    if (!byDay.has(day)) byDay.set(day, new Set());
    byDay.get(day).add(Number(hour));
  }

  return DAYS.filter((day) => byDay.has(day)).map((day) => {
    const hours = [...byDay.get(day)].sort((a, b) => a - b);
    const ranges = [];
    let start = hours[0];
    for (let i = 0; i < hours.length; i++) {
      if (hours[i + 1] !== hours[i] + 1) {
        ranges.push(formatRange(start, hours[i] + 1));
        start = hours[i + 1];
      }
    }
    return { day, ranges };
  });
}
