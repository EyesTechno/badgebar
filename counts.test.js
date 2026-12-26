import test from "node:test";
import assert from "node:assert/strict";
import { cleanCounts, cleanTiers, conflicts, fromFile, hasCounts, mergeTiers, toFile } from "./counts.js";

const file = (counts) => JSON.stringify({ badgebar: 1, counts });
// What a file gives when it has nothing else and everything in it could be used.
const NOTHING = { users: {}, history: {}, goals: {}, tiers: {}, skipped: false };

test("a saved file gives the same counts back", () => {
  const users = { octocat: { pair: 3, yolo: 1 }, constructor: { "galaxy-brain": 8 } };
  assert.deepEqual(fromFile(toFile(users)), { ...NOTHING, users });
});

test("keeps only known achievements with usable numbers", () => {
  const unusable = { "galaxy-brain": -1, "finishing-touch": 1.5, sponsor: "1", yolo: 2, "pull-shark": 9, nope: 4 };
  assert.deepEqual(cleanCounts({ pair: 3, ...unusable }), { pair: 3 });
  for (const bad of [null, 5, "x", [1]]) assert.deepEqual(cleanCounts(bad), {});
});

test("rejects files that are not from BadgeBar", () => {
  const texts = [
    "",
    "{",
    "null",
    "[]",
    "5",
    "{}",
    '{"badgebar":2,"counts":{"octocat":{"pair":1}}}',
    '{"badgebar":1,"counts":[]}',
    file({}),
    file({ octocat: { pair: "3" } }),
  ];
  for (const text of texts) assert.equal(fromFile(text), null, text);
});

test("a saved file gives the same history back", () => {
  const history = { octocat: [{ day: "2026-12-24", counts: { "pull-shark": 20, pair: 1 } }] };
  assert.deepEqual(fromFile(toFile({}, history), "2026-12-25"), { ...NOTHING, history });
  const broken = { octocat: [...history.octocat, { day: "x" }], "not valid": [], hubot: 5 };
  assert.deepEqual(fromFile(toFile({}, broken), "2026-12-25"), { ...NOTHING, history, skipped: true });
});

test("keeps only goals for tiers that exist", () => {
  const usable = { "pull-shark": 3, pair: 0 };
  const unusable = { starstruck: 4, "galaxy-brain": "1", "finishing-touch": -1, yolo: 0, nope: 1 };
  assert.deepEqual(cleanTiers({ ...usable, ...unusable }), usable);
  for (const bad of [null, 5, "x", [1]]) assert.deepEqual(cleanTiers(bad), {});
});

test("a saved file gives the same goals back", () => {
  const goals = { octocat: { "pull-shark": 3 } };
  assert.deepEqual(fromFile(toFile({}, {}, goals)), { ...NOTHING, goals });
  assert.deepEqual(fromFile(toFile({}, {}, { ...goals, hubot: { pair: 9 } })), { ...NOTHING, goals, skipped: true });
});

test("a saved file gives the same tiers back", () => {
  const tiers = { octocat: { "pull-shark": 3 }, constructor: { pair: 0 } };
  assert.deepEqual(fromFile(toFile({}, {}, {}, tiers)), { ...NOTHING, tiers });
  const withUnusable = toFile({}, {}, {}, { ...tiers, hubot: { pair: 4, yolo: 0 } });
  assert.deepEqual(fromFile(withUnusable), { ...NOTHING, tiers, skipped: true });
});

test("keeps the higher of two tiers", () => {
  const merged = mergeTiers({ pair: 2, starstruck: 0 }, { pair: 1, "galaxy-brain": 3 });
  assert.deepEqual(merged, { pair: 2, starstruck: 0, "galaxy-brain": 3 });
  assert.deepEqual(mergeTiers({ pair: 0 }), { pair: 0 });
});

test("says when part of a file was left out", () => {
  const users = { octocat: { pair: 3 } };
  const expected = { ...NOTHING, users, skipped: true };
  assert.deepEqual(fromFile(file({ octocat: { pair: 3, nope: 1 } })), expected);
  assert.deepEqual(fromFile(file({ ...users, "not valid": { pair: 1 }, hubot: null })), expected);
});

test("reads usernames in any case as the same user", () => {
  const { users } = fromFile(file({ Octocat: { pair: 3 }, octocat: { yolo: 1 } }));
  assert.deepEqual(users, { octocat: { pair: 3, yolo: 1 } });
});

test("finds the users whose counts would be replaced", () => {
  const saved = { octocat: { pair: 3, yolo: 0 }, hubot: { pair: 5 } };
  const incoming = { octocat: { pair: 3, yolo: 1 }, hubot: { pair: 0 }, monalisa: { pair: 2 } };
  assert.deepEqual(conflicts(saved, incoming), ["hubot"]);
});

test("knows when there is something to save", () => {
  assert.equal(hasCounts({ pair: 0 }), false);
  assert.equal(hasCounts({ pair: 0, yolo: 1 }), true);
});
