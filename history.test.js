import test from "node:test";
import assert from "node:assert/strict";
import { MAX_DAYS, addDay, cleanHistory, dayOf, estimate, mergeHistory, points } from "./history.js";

const snap = (day, pair) => ({ day, counts: { pair } });
const pointsOf = (...list) => list.map(([day, n]) => ({ day, n }));

test("keeps one snapshot per day, in order", () => {
  let history = addDay([], "2026-12-25", { pair: 1 });
  history = addDay(history, "2026-12-25", { pair: 2 });
  history = addDay(history, "2026-12-24", { pair: 0 });
  assert.deepEqual(history, [snap("2026-12-24", 0), snap("2026-12-25", 2)]);
});

test("forgets the oldest days when it is full", () => {
  let history = [];
  for (let i = 0; i < MAX_DAYS + 5; i++) {
    const day = dayOf(new Date(2025, 0, 1 + i));
    history = addDay(history, day, { pair: i });
  }
  assert.equal(history.length, MAX_DAYS);
  assert.equal(history[0].counts.pair, 5);
});

test("drops broken, impossible and future snapshots", () => {
  const data = [
    snap("2026-12-25", 1),
    snap("2026-12-26", 1),
    snap("2026-02-31", 1),
    snap("yesterday", 1),
    snap("2026-12-20", -1),
    null,
    5,
    { day: "2026-12-21" },
    { day: "2026-12-22", counts: { "pull-shark": 7, nope: 1 } },
  ];
  const usable = [{ day: "2026-12-22", counts: { "pull-shark": 7 } }, snap("2026-12-25", 1)];
  assert.deepEqual(cleanHistory(data, "2026-12-25"), usable);
  for (const bad of [null, {}, "x", 5]) assert.deepEqual(cleanHistory(bad, "2026-12-25"), []);
});

test("merging fills gaps without replacing a saved day", () => {
  const merged = mergeHistory([snap("2026-12-24", 3)], [snap("2026-12-23", 1), snap("2026-12-24", 9)]);
  assert.deepEqual(merged, [snap("2026-12-23", 1), snap("2026-12-24", 3)]);
});

test("a chart starts on the first day with a count", () => {
  const history = [{ day: "2026-12-23", counts: { yolo: 1 } }, snap("2026-12-24", 3)];
  assert.deepEqual(points(history, "pair"), pointsOf(["2026-12-24", 3]));
});

test("estimates when a target is reached at the recent pace", () => {
  const recent = [
    ["2026-12-05", 10],
    ["2026-12-10", 11],
    ["2026-12-25", 20],
  ];
  assert.equal(estimate(pointsOf(...recent), 30), "2027-01-14");
  // Only the last 30 days count.
  assert.equal(estimate(pointsOf(["2026-01-01", 0], ...recent), 30), "2027-01-14");
});

test("gives no estimate without enough to go on", () => {
  const twoSnapshots = pointsOf(["2026-12-05", 10], ["2026-12-25", 20]);
  const lessThanAWeek = pointsOf(["2026-12-20", 10], ["2026-12-21", 11], ["2026-12-25", 20]);
  const noGrowth = pointsOf(["2026-12-05", 20], ["2026-12-10", 20], ["2026-12-25", 20]);
  const wentDown = pointsOf(["2026-12-05", 10], ["2026-12-10", 30], ["2026-12-25", 20]);
  for (const points of [twoSnapshots, lessThanAWeek, noGrowth, wentDown]) assert.equal(estimate(points, 30), null);

  const reached = pointsOf(["2026-12-05", 10], ["2026-12-10", 11], ["2026-12-25", 20]);
  assert.equal(estimate(reached, 20), null);
  const moreThanTwoYears = pointsOf(["2026-12-05", 10], ["2026-12-10", 10], ["2026-12-25", 11]);
  assert.equal(estimate(moreThanTwoYears, 1024), null);
});
