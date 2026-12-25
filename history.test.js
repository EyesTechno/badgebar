import test from "node:test";
import assert from "node:assert/strict";
import { MAX_DAYS, addDay, cleanHistory, dayOf, mergeHistory, points } from "./history.js";

const snap = (day, pair) => ({ day, counts: { pair } });

test("keeps one snapshot per day, in order", () => {
  let history = addDay([], "2026-12-25", { pair: 1 });
  history = addDay(history, "2026-12-25", { pair: 2 });
  history = addDay(history, "2026-12-24", { pair: 0 });
  assert.deepEqual(history, [snap("2026-12-24", 0), snap("2026-12-25", 2)]);
});

test("forgets the oldest days when it is full", () => {
  let history = [];
  for (let i = 0; i < MAX_DAYS + 5; i++) history = addDay(history, dayOf(new Date(2025, 0, 1 + i)), { pair: i });
  assert.equal(history.length, MAX_DAYS);
  assert.equal(history[0].counts.pair, 5);
});

test("drops broken, impossible and future snapshots", () => {
  const data = [snap("2026-12-25", 1), snap("2026-12-26", 1), snap("2026-02-31", 1), snap("yesterday", 1), snap("2026-12-20", -1), null, 5, { day: "2026-12-21" }, { day: "2026-12-22", counts: { "pull-shark": 7, nope: 1 } }];
  assert.deepEqual(cleanHistory(data, "2026-12-25"), [{ day: "2026-12-22", counts: { "pull-shark": 7 } }, snap("2026-12-25", 1)]);
  for (const bad of [null, {}, "x", 5]) assert.deepEqual(cleanHistory(bad, "2026-12-25"), []);
});

test("merging fills gaps without replacing a saved day", () => {
  assert.deepEqual(mergeHistory([snap("2026-12-24", 3)], [snap("2026-12-23", 1), snap("2026-12-24", 9)]), [snap("2026-12-23", 1), snap("2026-12-24", 3)]);
});

test("a chart starts on the first day with a count", () => {
  assert.deepEqual(points([{ day: "2026-12-23", counts: { yolo: 1 } }, snap("2026-12-24", 3)], "pair"), [{ day: "2026-12-24", n: 3 }]);
});
