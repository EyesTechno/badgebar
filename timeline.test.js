import test from "node:test";
import assert from "node:assert/strict";
import { timeline } from "./timeline.js";

// { unit, bars: ["2026-12-21 2", …] }, with the first day of each bar and its count.
const show = ({ unit, bars }) => ({
  unit,
  bars: bars.map(({ start, n }) => `${new Date(start).toISOString().slice(0, 10)} ${n}`),
});

test("counts by day and keeps the empty days up to now", () => {
  const dates = ["2026-12-23T23:59:59Z", "2026-12-21T00:00:00Z", "2026-12-21T10:00:00Z"];
  const bars = ["2026-12-21 2", "2026-12-22 0", "2026-12-23 1", "2026-12-24 0", "2026-12-25 0"];
  assert.deepEqual(show(timeline(dates, new Date("2026-12-25T12:00:00Z"))), { unit: "day", bars });
});

test("moves to weeks, months and years as the dates spread out", () => {
  const now = new Date("2026-12-25T12:00:00Z");
  const weeks = timeline(["2026-11-25T00:00:00Z", "2026-12-20T00:00:00Z"], now);
  const mondays = ["2026-11-23 1", "2026-11-30 0", "2026-12-07 0", "2026-12-14 1", "2026-12-21 0"];
  assert.deepEqual(show(weeks), { unit: "week", bars: mondays });
  const months = timeline(["2025-01-31T00:00:00Z"], now);
  assert.equal(months.unit, "month");
  assert.equal(months.bars.length, 24);
  const years = timeline(["2024-12-31T00:00:00Z"], now);
  assert.deepEqual(show(years), { unit: "year", bars: ["2024-01-01 1", "2025-01-01 0", "2026-01-01 0"] });
});

test("has nothing to draw without dates", () => {
  assert.equal(timeline([], new Date()), null);
});
