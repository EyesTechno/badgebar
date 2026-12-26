import test from "node:test";
import assert from "node:assert/strict";
import { ACHIEVEMENTS, parseUser, progress } from "./progress.js";

test("reads usernames, mentions and profile URLs", () => {
  for (const s of ["octocat", " @octocat ", "https://github.com/octocat", "github.com/octocat/repo?tab=x"]) assert.equal(parseUser(s), "octocat");
});

test("reads old usernames that GitHub no longer lets people choose", () => {
  // github.com/foo- and github.com/foo--bar exist.
  for (const s of ["foo-", "foo--bar", "a--a"]) assert.equal(parseUser(s), s);
});

test("rejects invalid usernames", () => {
  for (const s of ["", "-a", "a_b", "a b", "a".repeat(40), "<b>"]) assert.equal(parseUser(s), "");
});

test("measures progress towards the next tier", () => {
  assert.deepEqual(progress([2, 16], 0), { level: 0, next: 2, left: 2, percent: 0 });
  assert.deepEqual(progress([2, 16], 8), { level: 1, next: 16, left: 8, percent: 50 });
  assert.deepEqual(progress([2, 16], 99), { level: 2, next: null, left: 0, percent: 100 });
});

test("tiers always go up and ids are unique", () => {
  for (const a of ACHIEVEMENTS) assert.deepEqual(a.tiers, [...a.tiers].sort((x, y) => x - y));
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, ACHIEVEMENTS.length);
});
