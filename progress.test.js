import test from "node:test";
import assert from "node:assert/strict";
import { ACHIEVEMENTS, ahead, parseUser, progress, standing } from "./progress.js";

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

test("never starts below the tier seen on the profile", () => {
  const tiers = [2, 16, 128, 1024];
  assert.deepEqual(standing(tiers, 27, 2), { n: 128, floor: true });
  assert.deepEqual(standing(tiers, undefined, 0), { n: 2, floor: true });
  assert.deepEqual(standing(tiers, 0, 3), { n: 1024, floor: true });
  // A count that is higher than the tier wins.
  assert.deepEqual(standing(tiers, 176, 0), { n: 176, floor: false });
  assert.deepEqual(standing(tiers, 128, 2), { n: 128, floor: false });
  assert.deepEqual(standing(tiers, 5, undefined), { n: 5, floor: false });
  assert.deepEqual(standing(tiers, undefined, undefined), { n: undefined, floor: false });
});

test("knows when the count is ahead of the profile", () => {
  const tiers = [2, 16, 128, 1024];
  for (const [count, tier, expected] of [[1, undefined, false], [undefined, undefined, false], [2, undefined, true], [20, 0, true], [20, 1, false], [20, 3, false], [undefined, 2, false], [2000, 3, false], [2000, 2, true]]) assert.equal(ahead(tiers, count, tier), expected, `${count}, ${tier}`);
  assert.equal(ahead([1], 1), false, "a tick says that the badge is there");
});
