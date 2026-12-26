import test from "node:test";
import assert from "node:assert/strict";
import { cleanCounts, cleanGoals, conflicts, fromFile, hasCounts, mergeTiers, toFile } from "./counts.js";

const file = (counts) => JSON.stringify({ badgebar: 1, counts });

test("a saved file gives the same counts back", () => {
  const users = { octocat: { pair: 3, yolo: 1 }, constructor: { "galaxy-brain": 8 } };
  assert.deepEqual(fromFile(toFile(users)), { users, history: {}, goals: {}, tiers: {}, skipped: false });
});

test("keeps only known achievements with usable numbers", () => {
  assert.deepEqual(cleanCounts({ pair: 3, "galaxy-brain": -1, "finishing-touch": 1.5, sponsor: "1", yolo: 2, "pull-shark": 9, nope: 4 }), { pair: 3 });
  for (const bad of [null, 5, "x", [1]]) assert.deepEqual(cleanCounts(bad), {});
});

test("rejects files that are not from BadgeBar", () => {
  for (const text of ["", "{", "null", "[]", "5", "{}", '{"badgebar":2,"counts":{"octocat":{"pair":1}}}', '{"badgebar":1,"counts":[]}', file({}), file({ octocat: { pair: "3" } })]) assert.equal(fromFile(text), null, text);
});

test("a saved file gives the same history back", () => {
  const history = { octocat: [{ day: "2026-12-24", counts: { "pull-shark": 20, pair: 1 } }] };
  assert.deepEqual(fromFile(toFile({}, history), "2026-12-25"), { users: {}, history, goals: {}, tiers: {}, skipped: false });
  assert.deepEqual(fromFile(toFile({}, { octocat: [...history.octocat, { day: "x" }], "not valid": [], hubot: 5 }), "2026-12-25"), { users: {}, history, goals: {}, tiers: {}, skipped: true });
});

test("keeps only goals for tiers that exist", () => {
  assert.deepEqual(cleanGoals({ "pull-shark": 3, pair: 0, starstruck: 4, "galaxy-brain": "1", "finishing-touch": -1, yolo: 0, nope: 1 }), { "pull-shark": 3, pair: 0 });
  for (const bad of [null, 5, "x", [1]]) assert.deepEqual(cleanGoals(bad), {});
});

test("a saved file gives the same goals back", () => {
  const goals = { octocat: { "pull-shark": 3 } };
  assert.deepEqual(fromFile(toFile({}, {}, goals)), { users: {}, history: {}, goals, tiers: {}, skipped: false });
  assert.deepEqual(fromFile(toFile({}, {}, { ...goals, hubot: { pair: 9 } })), { users: {}, history: {}, goals, tiers: {}, skipped: true });
});

test("a saved file gives the same tiers back", () => {
  const tiers = { octocat: { "pull-shark": 3 }, constructor: { pair: 0 } };
  assert.deepEqual(fromFile(toFile({}, {}, {}, tiers)), { users: {}, history: {}, goals: {}, tiers, skipped: false });
  assert.deepEqual(fromFile(toFile({}, {}, {}, { ...tiers, hubot: { pair: 4, yolo: 0 } })), { users: {}, history: {}, goals: {}, tiers, skipped: true });
});

test("keeps the higher of two tiers", () => {
  assert.deepEqual(mergeTiers({ pair: 2, starstruck: 0 }, { pair: 1, "galaxy-brain": 3 }), { pair: 2, starstruck: 0, "galaxy-brain": 3 });
  assert.deepEqual(mergeTiers({ pair: 0 }), { pair: 0 });
});

test("says when part of a file was left out", () => {
  assert.deepEqual(fromFile(file({ octocat: { pair: 3, nope: 1 } })), { users: { octocat: { pair: 3 } }, history: {}, goals: {}, tiers: {}, skipped: true });
  assert.deepEqual(fromFile(file({ octocat: { pair: 3 }, "not valid": { pair: 1 }, hubot: null })), { users: { octocat: { pair: 3 } }, history: {}, goals: {}, tiers: {}, skipped: true });
});

test("reads usernames in any case as the same user", () => {
  assert.deepEqual(fromFile(file({ Octocat: { pair: 3 }, octocat: { yolo: 1 } })).users, { octocat: { pair: 3, yolo: 1 } });
});

test("finds the users whose counts would be replaced", () => {
  const saved = { octocat: { pair: 3, yolo: 0 }, hubot: { pair: 5 } };
  assert.deepEqual(conflicts(saved, { octocat: { pair: 3, yolo: 1 }, hubot: { pair: 0 }, monalisa: { pair: 2 } }), ["hubot"]);
});

test("knows when there is something to save", () => {
  assert.equal(hasCounts({ pair: 0 }), false);
  assert.equal(hasCounts({ pair: 0, yolo: 1 }), true);
});
