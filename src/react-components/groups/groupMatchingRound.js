import { DAYS, hourLabel, slotId, sortSlots } from "@utils/slots";
import { toMillis } from "@utils/time";

const WEEKDAYS = DAYS.slice(0, 5);
const WEEKEND = DAYS.slice(5);

function block(days, from, to) {
  const slots = [];
  for (const day of days) {
    for (let hour = from; hour < to; hour++) slots.push(slotId(day, hour));
  }
  return slots;
}

export const PRESETS = {
  weekdayEvenings: { label: "Weekday evenings", slots: () => block(WEEKDAYS, 17, 20) },
  eveningsWeekends: { label: "Evenings + weekends", slots: () => [...block(DAYS, 17, 20), ...block(WEEKEND, 10, 17)] },
  anyTime: { label: "Any time", slots: () => block(DAYS, 8, 22) },
};

export function applyPreset(name) {
  const preset = PRESETS[name];
  if (!preset) throw new Error(`Unknown preset: ${name}`);
  return sortSlots([...new Set(preset.slots())]);
}

function hourRanges(hours) {
  const sorted = [...hours].sort((a, b) => a - b);
  const ranges = [];
  for (const hour of sorted) {
    const last = ranges[ranges.length - 1];
    if (last && last[1] === hour) last[1] = hour + 1;
    else ranges.push([hour, hour + 1]);
  }
  return ranges;
}

function compactRange([from, to]) {
  const start = hourLabel(from);
  const end = hourLabel(to);
  return start.slice(-3) === end.slice(-3) ? `${start.slice(0, -3)}–${end}` : `${start}–${end}`;
}

// "Wed-18" -> "Wed 6–7 PM": one offered hour, written as a range.
export function windowLabel(slot) {
  const [day, hour] = slot.split("-");
  return `${day} ${compactRange([Number(hour), Number(hour) + 1])}`;
}

function dayList(days) {
  if (days.length === 1) return days[0];
  const first = DAYS.indexOf(days[0]);
  const inARow = days.every((day, i) => DAYS.indexOf(day) === first + i);
  return inARow ? `${days[0]}–${days[days.length - 1]}` : days.join(", ");
}

export function summarizeWindows(slots) {
  const unique = [...new Set(slots)];
  if (unique.length === 0) return "No windows selected";

  const n = unique.length;
  const head = `${n} one-hour ${n === 1 ? "window" : "windows"} selected`;
  const hoursByDay = {};
  for (const slot of unique) {
    const [day, hour] = slot.split("-");
    if (!DAYS.includes(day)) continue;
    (hoursByDay[day] ??= new Set()).add(Number(hour));
  }

  const days = DAYS.filter((day) => hoursByDay[day]);
  const rangesByDay = days.map((day) => hourRanges(hoursByDay[day]));
  const firstRanges = JSON.stringify(rangesByDay[0]);
  const allSame = days.length > 0 && rangesByDay.every((ranges) => JSON.stringify(ranges) === firstRanges);

  return allSame
    ? `${head} · ${dayList(days)}, ${rangesByDay[0].map(compactRange).join(", ")}`
    : `${head} · ${days.length} days`;
}

export const AVAILABILITY_QUESTION = { id: "availability", type: "availability", label: "Availability", required: true };
export const SHARED_AVAILABILITY_RULE = {
  id: "shared-availability",
  label: "Shared availability",
  ruleText: "Every group shares at least two of the times above.",
};

export const RULE_TEMPLATES = [
  {
    id: "similarity-challenges",
    type: "multichoice",
    label: "Similar challenges in the course",
    prompt: "Which parts of the course have been hardest for you?",
    options: ["Lectures", "Homework", "Exams", "Projects", "Time management"],
    required: false,
    matchOn: "same",
    ruleText: "Group students who say the same parts of the course have been hardest.",
  },
  {
    id: "similarity-gender",
    type: "gender",
    label: "Gender",
    prompt:
      "Used to group you with students who answered the same, when at least three students share your answer. If fewer than three do, your instructor may be told that a group needs a closer look, but not who or what you answered. Skip it, or pick Prefer not to say, to opt out of both.",
    required: false,
    matchOn: "same",
    ruleText:
      "Group students who give the same answer, when at least three students share it. Groups with a rarer answer are flagged for review. Prefer not to say is never used.",
  },
  {
    id: "similarity-interests",
    type: "interests",
    label: "Interests & About You",
    prompt: "Pick the topics you are interested in.",
    required: false,
    matchOn: "same",
    ruleText: "Group students who picked the same interests.",
  },
];

export const ruleTemplate = (id) => RULE_TEMPLATES.find((rule) => rule.id === id);

export const defaultQuestions = () =>
  [AVAILABILITY_QUESTION, ruleTemplate("similarity-challenges"), ruleTemplate("similarity-gender")].map((q) => ({ ...q }));

export const MIN_SHARED_ANSWERS = 3;
export const PREFER_NOT_TO_SAY = "Prefer not to say";
const RARE_ANSWER_REASON = "A student's answer to Gender is shared by fewer than three classmates.";

export function rareAnswerFlags(groups, students) {
  const genderOf = (s) => s?.answers?.["similarity-gender"];
  const counts = {};
  for (const s of students) {
    const answer = genderOf(s);
    if (s.responded === false || !answer || answer === PREFER_NOT_TO_SAY) continue;
    counts[answer] = (counts[answer] ?? 0) + 1;
  }

  const byUid = Object.fromEntries(students.map((s) => [s.uid, s]));
  const isRare = (uid) => {
    const answer = genderOf(byUid[uid]);
    return counts[answer] > 0 && counts[answer] < MIN_SHARED_ANSWERS;
  };

  return groups
    .filter((group) => group.memberIds.some(isRare))
    .map((group) => ({ groupId: group.id, reason: RARE_ANSWER_REASON }));
}

const freeSet = (s) => new Set([...(s.availability ?? []), ...(s.ifNeeded ?? [])]);
const toSet = (slots) => (slots == null ? null : slots instanceof Set ? slots : new Set(slots));

export function suggestWindowsFor(uid, students, offered, { minClassmates = 3, max = 2 } = {}) {
  const me = students.find((s) => s.uid === uid);
  const mine = me ? freeSet(me) : new Set();
  const others = students.filter((s) => s.uid !== uid && s.responded !== false).map(freeSet);

  let options = toSet(offered);
  if (options === null) {
    options = new Set();
    for (const free of others) for (const slot of free) options.add(slot);
  }

  const candidates = [];
  sortSlots([...options]).forEach((slot, position) => {
    if (mine.has(slot)) return;
    candidates.push({ slot, position, count: others.filter((free) => free.has(slot)).length });
  });

  return candidates
    .filter((c) => c.count >= minClassmates)
    .sort((a, b) => b.count - a.count || a.position - b.position)
    .slice(0, max)
    .map((c) => c.slot);
}

export function addIfNeeded(answer, windows) {
  const old = Array.isArray(answer) ? { available: answer, ifNeeded: [] } : (answer ?? {});
  const available = [...(old.available ?? [])];
  const ifNeeded = new Set(old.ifNeeded ?? []);
  for (const window of windows) {
    if (!available.includes(window)) ifNeeded.add(window);
  }
  return { available, ifNeeded: sortSlots([...ifNeeded]) };
}

export const isPending = (request) => Boolean(request) && !request.reply && !request.closedAt;

// The three answers a student can give to an hours request.
export const HOURS_REPLY = { ADDED: "added", OWN_TIME: "ownTime", INSTRUCTOR_DECIDES: "instructorDecides" };

// The student's availability answer after they pick a choice. Only "added"
// changes hours, and it only adds the request's suggested hours as if-needed.
export function applyHoursReply(answer, request, choice) {
  if (!Object.values(HOURS_REPLY).includes(choice)) throw new Error(`Unknown hours reply: ${choice}`);
  const windows = choice === HOURS_REPLY.ADDED ? (request?.suggested ?? []) : [];
  return addIfNeeded(answer, windows);
}

// A reply is stored on the student's response and names the ask it answers.
// If the instructor asks again, askedAt changes and the old reply stops counting.
export function isAnswered(request, response) {
  const repliedTo = toMillis(response?.hoursReply?.forAskedAt);
  return repliedTo !== 0 && repliedTo === toMillis(request?.askedAt);
}

// Provisional: surveys do not store offeredWindows yet (the DCD says they will).
// Until the survey builder writes it, every day between startHour and endHour
// counts as offered. Returns null when the survey has neither.
export function offeredWindowsFor(survey) {
  if (Array.isArray(survey?.offeredWindows)) return survey.offeredWindows;
  if (!Number.isInteger(survey?.startHour) || !Number.isInteger(survey?.endHour)) return null;
  return block(DAYS, survey.startHour, survey.endHour);
}

function answerValues(student, q) {
  const value = student.answers?.[q.id];
  if (value === undefined || value === null || value === "") return [];
  return Array.isArray(value) ? value : [value];
}

export function byMatchingQuestions(questions, students) {
  const rules = (questions ?? []).filter((q) => q.matchOn === "same");
  const counts = new Map();
  for (const s of students) {
    for (const q of rules) {
      for (const v of answerValues(s, q)) {
        const key = `${q.id}\u0000${v}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }

  const usable = (q, v) => v !== PREFER_NOT_TO_SAY && (counts.get(`${q.id}\u0000${v}`) ?? 0) >= MIN_SHARED_ANSWERS;

  return (student, members, shared) => {
    let score = shared.length;
    for (const q of rules) {
      const mine = answerValues(student, q).filter((v) => usable(q, v));
      for (const member of members) {
        const theirs = answerValues(member, q);
        score += mine.filter((v) => theirs.includes(v)).length;
      }
    }
    return score;
  };
}

export function strategyFor(survey, students) {
  const hasRules = (survey.questions ?? []).some((q) => q.matchOn === "same");
  return hasRules ? byMatchingQuestions(survey.questions, students) : null;
}
