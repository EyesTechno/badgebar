import { ACHIEVEMENTS, hasTiers, parseUser } from "./progress.js";
import { cleanHistory } from "./history.js";

// The counts people type, kept as { username: { achievement: number } }.
const MANUAL = ACHIEVEMENTS.filter((achievement) => !achievement.auto);

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (achievement, value) =>
  Number.isSafeInteger(value) && value >= 0 && (hasTiers(achievement) || value <= 1);
const isTier = (achievement, value) =>
  hasTiers(achievement) && Number.isInteger(value) && achievement.tiers[value] !== undefined;

// Keeps only the known achievements that have a usable value.
function keepUsable(data, achievements, isUsable) {
  if (!isObject(data)) return {};
  const usable = achievements.filter((one) => Object.hasOwn(data, one.id) && isUsable(one, data[one.id]));
  return Object.fromEntries(usable.map(({ id }) => [id, data[id]]));
}

export const cleanCounts = (data, achievements = MANUAL) => keepUsable(data, achievements, isCount);

// Goals are { achievement: index of the chosen tier }. The tiers seen on a profile have the same shape.
export const cleanTiers = (data) => keepUsable(data, ACHIEVEMENTS, isTier);

// A badge does not go down, so the higher of two tiers is the one that stays.
export function mergeTiers(a = {}, b = {}) {
  const ids = Object.keys({ ...a, ...b });
  return Object.fromEntries(ids.map((id) => [id, Math.max(a[id] ?? 0, b[id] ?? 0)]));
}

export const hasCounts = (own) => Object.values(own).some((count) => count > 0);

export const toFile = (users, history = {}, goals = {}, tiers = {}) =>
  JSON.stringify({ badgebar: 1, counts: users, history, goals, tiers }) + "\n";

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const replace = (before, now) => now;
const combine = (before, now) => ({ ...before, ...now });

// Reads a part of the file, { username: data }, and says if something in it was left out.
// "join" decides what to do with a username that is there twice, in capital and small letters.
function readPart(part, { hasShape = isObject, clean, join = replace }) {
  const users = new Map();
  let skipped = false;
  for (const [name, data] of Object.entries(isObject(part) ? part : {})) {
    const usable = clean(data);
    const size = Object.keys(usable).length;
    const isUser = parseUser(name) === name;
    if (!isUser || !hasShape(data) || size < Object.keys(data).length) skipped = true;
    if (isUser && size) users.set(name.toLowerCase(), join(users.get(name.toLowerCase()), usable));
  }
  return { users: Object.fromEntries(users), skipped };
}

// Returns the usable counts, history, goals and tiers of a file and whether something in it was left out,
// or null when there is nothing to use.
export function fromFile(text, today) {
  const file = parse(text);
  if (!isObject(file) || file.badgebar !== 1 || !isObject(file.counts)) return null;

  const counts = readPart(file.counts, { clean: cleanCounts, join: combine });
  const history = readPart(file.history, { hasShape: Array.isArray, clean: (days) => cleanHistory(days, today) });
  const goals = readPart(file.goals, { clean: cleanTiers });
  const tiers = readPart(file.tiers, { clean: cleanTiers });

  const parts = [counts, history, goals, tiers];
  if (parts.every(({ users }) => !Object.keys(users).length)) return null;
  return {
    users: counts.users,
    history: history.users,
    goals: goals.users,
    tiers: tiers.users,
    skipped: parts.some((part) => part.skipped),
  };
}

// Users whose saved counts would change to something else, so the page can ask first.
export function conflicts(saved, incoming) {
  const changes = (user) =>
    Object.entries(incoming[user]).some(([id, count]) => saved[user][id] > 0 && saved[user][id] !== count);
  return Object.keys(incoming).filter((user) => Object.hasOwn(saved, user) && changes(user));
}
