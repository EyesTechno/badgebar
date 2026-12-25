import { ACHIEVEMENTS } from "./progress.js";
import { cleanCounts } from "./counts.js";

// One snapshot per day, oldest first: [{ day: "2026-12-25", counts: { achievement: number } }]
export const MAX_DAYS = 365;

export const dayOf = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
export const toDate = (day) => new Date(day + "T00:00:00Z");
const isDay = (day) => typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day) && !isNaN(toDate(day)) && toDate(day).toISOString().startsWith(day);

const tidy = (days) => [...days].map(([day, counts]) => ({ day, counts })).sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-MAX_DAYS);

// Drops what is not a snapshot, days that have not come yet and unusable numbers.
export function cleanHistory(data, today) {
  const days = new Map();
  for (const item of Array.isArray(data) ? data : []) {
    const counts = cleanCounts(item?.counts, ACHIEVEMENTS);
    if (isDay(item?.day) && item.day <= today && Object.keys(counts).length) days.set(item.day, counts);
  }
  return tidy(days);
}

// The last snapshot of a day is the one that stays.
export const addDay = (history, day, counts) => tidy(new Map([...history.map((s) => [s.day, s.counts]), [day, counts]]));

// Fills the gaps in the saved history. A day that is already here is not replaced.
export const mergeHistory = (saved, incoming) => tidy(new Map([...incoming, ...saved].map((s) => [s.day, s.counts])));

export const points = (history, id) => history.filter((s) => id in s.counts).map((s) => ({ day: s.day, n: s.counts[id] }));

// The day a target would be reached at the pace of the last 30 days, or null when there is too little to go on:
// fewer than 3 snapshots, less than a week, no growth, a count that went down, or more than 2 years to go.
export function estimate(points, target) {
  const last = points.at(-1), daysTo = (p) => (toDate(last.day) - toDate(p.day)) / 864e5;
  const recent = points.filter((p) => daysTo(p) <= 30);
  if (recent.length < 3 || last.n >= target || recent.some((p, i) => i && p.n < recent[i - 1].n)) return null;
  const span = daysTo(recent[0]), gain = last.n - recent[0].n, wait = Math.ceil(((target - last.n) * span) / gain);
  if (span < 7 || !gain || wait > 730) return null;
  return new Date(+toDate(last.day) + wait * 864e5).toISOString().slice(0, 10);
}
