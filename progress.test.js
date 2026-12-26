import test from "node:test";
import assert from "node:assert/strict";
import { ACHIEVEMENTS, isAhead, parseUser, progress, standing } from "./progress.js";

test("reads usernames, mentions and profile URLs", () => {
  for (const text of ["octocat", " @octocat ", "https://github.com/octocat", "github.com/octocat/repo?tab=x"]) {
    assert.equal(parseUser(text), "octocat");
  }
});

test("reads old usernames that GitHub no longer lets people choose", () => {
  // github.com/foo- and github.com/foo--bar exist.
  for (const name of ["foo-", "foo--bar", "a--a"]) assert.equal(parseUser(name), name);
});

test("rejects invalid usernames", () => {
  for (const text of ["", "-a", "a_b", "a b", "a".repeat(40), "<b>"]) assert.equal(parseUser(text), "");
});

test("measures progress towards the next tier", () => {
  assert.deepEqual(progress([2, 16], 0), { level: 0, next: 2, left: 2, percent: 0 });
  assert.deepEqual(progress([2, 16], 8), { level: 1, next: 16, left: 8, percent: 50 });
  assert.deepEqual(progress([2, 16], 99), { level: 2, next: null, left: 0, percent: 100 });
});

test("tiers always go up and ids are unique", () => {
  for (const { tiers } of ACHIEVEMENTS)
    assert.deepEqual(
      tiers,
      tiers.toSorted((a, b) => a - b),
    );
  assert.equal(new Set(ACHIEVEMENTS.map(({ id }) => id)).size, ACHIEVEMENTS.length);
});

test("never starts below the tier seen on the profile", () => {
  const tiers = [2, 16, 128, 1024];
  assert.deepEqual(standing(tiers, 27, 2), { count: 128, isFloor: true });
  assert.deepEqual(standing(tiers, undefined, 0), { count: 2, isFloor: true });
  assert.deepEqual(standing(tiers, 0, 3), { count: 1024, isFloor: true });
  // A count that is higher than the tier wins.
  assert.deepEqual(standing(tiers, 176, 0), { count: 176, isFloor: false });
  assert.deepEqual(standing(tiers, 128, 2), { count: 128, isFloor: false });
  assert.deepEqual(standing(tiers, 5, undefined), { count: 5, isFloor: false });
  assert.deepEqual(standing(tiers, undefined, undefined), { count: undefined, isFloor: false });
});

test("knows when the count is ahead of the profile", () => {
  const tiers = [2, 16, 128, 1024];
  const cases = [
    { count: 1, tier: undefined, expected: false },
    { count: undefined, tier: undefined, expected: false },
    { count: 2, tier: undefined, expected: true },
    { count: 20, tier: 0, expected: true },
    { count: 20, tier: 1, expected: false },
    { count: 20, tier: 3, expected: false },
    { count: undefined, tier: 2, expected: false },
    { count: 2000, tier: 3, expected: false },
    { count: 2000, tier: 2, expected: true },
  ];
  for (const { count, tier, expected } of cases) {
    assert.equal(isAhead(tiers, count, tier), expected, `${count}, ${tier}`);
  }
  assert.equal(isAhead([1], 1), false, "a tick says that the badge is there");
});
