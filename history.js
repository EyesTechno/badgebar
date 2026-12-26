import { ACHIEVEMENTS } from "./progress.js";
import { cleanCounts } from "./counts.js";

// One snapshot per day, oldest first: [{ day: "2026-12-25", counts: { achievement: number } }]
export const MAX_DAYS = 365;
export const DAY = 24 * 60 * 60 * 1000;

const twoDigits = (number) => String(number).padStart(2, "0");
export const dayOf = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(twoDigits).join("-");
export const today = () => dayOf(new Date());
export const toDate = (day) => new Date(day + "T00:00:00Z");

// The last part refuses days that do not exist, such as "2026-02-31".
function isDay(day) {
  if (typeof day !== "string" || !/^\d{4}-\d\d-\d\d$/.test(day)) return false;
  const date = toDate(day);
  return !isNaN(date) && date.toISOString().startsWith(day);
}

// From a map of days to the list that is saved.
function toHistory(countsByDay) {
  const snapshots = Array.from(countsByDay, ([day, counts]) => ({ day, counts }));
  return snapshots.sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-MAX_DAYS);
}

const toEntries = (history) => history.map(({ day, counts }) => [day, counts]);

// Drops what is not a snapshot, days that have not come yet and unusable numbers.
export function cleanHistory(data, lastDay) {
  const countsByDay = new Map();
  for (const snapshot of Array.isArray(data) ? data : []) {
    const counts = cleanCounts(snapshot?.counts, ACHIEVEMENTS);
    const hasCome = isDay(snapshot?.day) && snapshot.day <= lastDay;
    if (hasCome && Object.keys(counts).length) countsByDay.set(snapshot.day, counts);
  }
  return toHistory(countsByDay);
}

// The last snapshot of a day is the one that stays.
export const addDay = (history, day, counts) => toHistory(new Map([...toEntries(history), [day, counts]]));

// Fills the gaps in the saved history. A day that is already here is not replaced.
export const mergeHistory = (saved, incoming) => toHistory(new Map(toEntries([...incoming, ...saved])));

// The counts of one achievement: [{ day, n }]
export const points = (history, id) =>
  history.filter(({ counts }) => id in counts).map(({ day, counts }) => ({ day, n: counts[id] }));

const PACE_DAYS = 30;
const MIN_POINTS = 3;
const MIN_DAYS = 7;
const MAX_WAIT_DAYS = 730;

// The day a target would be reached at the pace of the last 30 days, or null when there is too little to go on:
// fewer than 3 snapshots, less than a week, no growth, a count that went down, or more than 2 years to go.
export function estimate(points, target) {
  const last = points.at(-1);
  const daysToLast = ({ day }) => (toDate(last.day) - toDate(day)) / DAY;
  const recent = points.filter((point) => daysToLast(point) <= PACE_DAYS);
  if (recent.length < MIN_POINTS || last.n >= target) return null;

  const wentDown = recent.some((point, i) => i > 0 && point.n < recent[i - 1].n);
  const span = daysToLast(recent[0]);
  const gain = last.n - recent[0].n;
  if (wentDown || span < MIN_DAYS || !gain) return null;

  const wait = Math.ceil(((target - last.n) * span) / gain);
  if (wait > MAX_WAIT_DAYS) return null;
  return new Date(toDate(last.day).getTime() + wait * DAY).toISOString().slice(0, 10);
}
