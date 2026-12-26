// Moves what the browser keeps to another device, in a file.
import { conflicts, fromFile, hasCounts, mergeTiers, toFile } from "./counts.js";
import { mergeHistory, today } from "./history.js";
import { savedCounts, savedGoals, savedHistory, savedTiers } from "./storage.js";

const MAX_SIZE = 2e7;

// The saved counts of everyone. The ones on the page can be newer, if the browser did not let it save them.
function allCounts(view) {
  const users = savedCounts.readAll();
  if (view) users[view.user.toLowerCase()] = view.own;
  return Object.fromEntries(Object.entries(users).filter(([, own]) => hasCounts(own)));
}

// Returns null when there is nothing to save.
export function writeFile(view) {
  const parts = [allCounts(view), savedHistory.readAll(), savedGoals.readAll(), savedTiers.readAll()];
  if (parts.every((users) => !Object.keys(users).length)) return null;
  return new Blob([toFile(...parts)], { type: "application/json" });
}

// Returns null when the file has nothing for this page.
export async function readFile(file, view) {
  if (file.size >= MAX_SIZE) return null;
  const found = fromFile(await file.text().catch(() => ""), today());
  if (!found) return null;
  const parts = [found.users, found.history, found.goals, found.tiers];
  return {
    ...found,
    names: [...new Set(parts.flatMap(Object.keys))],
    replaced: conflicts(allCounts(view), found.users),
  };
}

// Days and goals that are already here stay as they are.
function saveUser(user, found, counts) {
  // Object.hasOwn, because "constructor" is a real username and every object has one.
  const has = (part) => Object.hasOwn(part, user);
  const results = [];
  if (has(found.users)) results.push(savedCounts.save(user, { ...counts[user], ...found.users[user] }));
  if (has(found.history)) {
    results.push(savedHistory.save(user, mergeHistory(savedHistory.read(user), found.history[user])));
  }
  if (has(found.goals)) results.push(savedGoals.save(user, { ...found.goals[user], ...savedGoals.read(user) }));
  if (has(found.tiers)) results.push(savedTiers.save(user, mergeTiers(savedTiers.read(user), found.tiers[user])));
  return results.every(Boolean);
}

// Saves what a file has, and says whether the browser let it.
export function saveFound(found, view) {
  const counts = allCounts(view);
  return found.names.map((user) => saveUser(user, found, counts)).every(Boolean);
}

// The same for the user on the page.
export function addToView(found, view) {
  const user = view.user.toLowerCase();
  view.own = { ...view.own, ...found.users[user] };
  view.goals = { ...found.goals[user], ...view.goals };
  view.tiers = mergeTiers(view.tiers, found.tiers[user]);
  view.isKept ||= found.names.includes(user);
}
