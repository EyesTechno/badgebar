import { ACHIEVEMENTS, parseUser } from "./progress.js";

// The counts people type, kept as { username: { achievement: number } }.
const manual = ACHIEVEMENTS.filter((a) => !a.auto);
const isCount = (a, n) => Number.isSafeInteger(n) && n >= 0 && (a.tiers.length > 1 || n <= 1);
const isObject = (x) => typeof x === "object" && x !== null && !Array.isArray(x);

// Keeps only the known achievements that have a usable number.
export function cleanCounts(data) {
  return isObject(data) ? Object.fromEntries(manual.filter((a) => Object.hasOwn(data, a.id) && isCount(a, data[a.id])).map((a) => [a.id, data[a.id]])) : {};
}

export const hasCounts = (own) => Object.values(own).some((n) => n > 0);

export const toFile = (users) => JSON.stringify({ badgebar: 1, counts: users }, null, 2) + "\n";

// Returns the usable counts of a file and whether something in it was left out, or null when it is not a BadgeBar file.
export function fromFile(text) {
  let file;
  try { file = JSON.parse(text); } catch { return null; }
  if (!isObject(file) || file.badgebar !== 1 || !isObject(file.counts)) return null;
  const users = new Map();
  let skipped = false;
  for (const [name, data] of Object.entries(file.counts)) {
    const own = cleanCounts(data), kept = Object.keys(own).length;
    if (!isObject(data) || kept < Object.keys(data).length) skipped = true;
    if (parseUser(name) !== name) skipped = true;
    else if (kept) users.set(name.toLowerCase(), { ...users.get(name.toLowerCase()), ...own });
  }
  return users.size ? { users: Object.fromEntries(users), skipped } : null;
}

// Users whose saved counts would change to something else, so the page can ask first.
export function conflicts(saved, incoming) {
  return Object.keys(incoming).filter((user) => Object.hasOwn(saved, user) && Object.entries(incoming[user]).some(([id, n]) => saved[user][id] > 0 && saved[user][id] !== n));
}
