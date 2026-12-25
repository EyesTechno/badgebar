import { ACHIEVEMENTS, parseUser } from "./progress.js";
import { cleanHistory } from "./history.js";

// The counts people type, kept as { username: { achievement: number } }.
const manual = ACHIEVEMENTS.filter((a) => !a.auto);
const isCount = (a, n) => Number.isSafeInteger(n) && n >= 0 && (a.tiers.length > 1 || n <= 1);
const isObject = (x) => typeof x === "object" && x !== null && !Array.isArray(x);

// Keeps only the known achievements that have a usable number.
export function cleanCounts(data, list = manual) {
  return isObject(data) ? Object.fromEntries(list.filter((a) => Object.hasOwn(data, a.id) && isCount(a, data[a.id])).map((a) => [a.id, data[a.id]])) : {};
}

// Goals are { achievement: index of the chosen tier }.
export const cleanGoals = (data) => (isObject(data) ? Object.fromEntries(ACHIEVEMENTS.filter((a) => a.tiers.length > 1 && Object.hasOwn(data, a.id) && Number.isInteger(data[a.id]) && a.tiers[data[a.id]]).map((a) => [a.id, data[a.id]])) : {});

export const hasCounts = (own) => Object.values(own).some((n) => n > 0);

export const toFile = (users, history = {}, goals = {}) => JSON.stringify({ badgebar: 1, counts: users, history, goals }) + "\n";

// Returns the usable counts, history and goals of a file and whether something in it was left out, or null when there is nothing to use.
export function fromFile(text, today) {
  let file;
  try { file = JSON.parse(text); } catch { return null; }
  if (!isObject(file) || file.badgebar !== 1 || !isObject(file.counts)) return null;
  const users = new Map(), history = new Map(), goals = new Map();
  let skipped = false;
  for (const [name, data] of Object.entries(file.counts)) {
    const own = cleanCounts(data), kept = Object.keys(own).length;
    if (!isObject(data) || kept < Object.keys(data).length) skipped = true;
    if (parseUser(name) !== name) skipped = true;
    else if (kept) users.set(name.toLowerCase(), { ...users.get(name.toLowerCase()), ...own });
  }
  for (const [name, data] of Object.entries(isObject(file.history) ? file.history : {})) {
    const days = cleanHistory(data, today);
    if (parseUser(name) !== name || !Array.isArray(data) || days.length < data.length) skipped = true;
    if (parseUser(name) === name && days.length) history.set(name.toLowerCase(), days);
  }
  for (const [name, data] of Object.entries(isObject(file.goals) ? file.goals : {})) {
    const own = cleanGoals(data), kept = Object.keys(own).length;
    if (parseUser(name) !== name || !isObject(data) || kept < Object.keys(data).length) skipped = true;
    if (parseUser(name) === name && kept) goals.set(name.toLowerCase(), own);
  }
  return users.size || goals.size || history.size ? { users: Object.fromEntries(users), history: Object.fromEntries(history), goals: Object.fromEntries(goals), skipped } : null;
}

// Users whose saved counts would change to something else, so the page can ask first.
export function conflicts(saved, incoming) {
  return Object.keys(incoming).filter((user) => Object.hasOwn(saved, user) && Object.entries(incoming[user]).some(([id, n]) => saved[user][id] > 0 && saved[user][id] !== n));
}
