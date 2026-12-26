import { DAY } from "./history.js";

// The start of the day, week (Monday), month or year of a date, and of the one after it, all in UTC as GitHub does.
// "most" is how many bars of each fit in the chart.
const UNITS = {
  day: {
    most: 14,
    floor: (date) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    next: (date) => date.getTime() + DAY,
  },
  week: {
    most: 14,
    floor(date) {
      const daysSinceMonday = (date.getUTCDay() + 6) % 7;
      return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - daysSinceMonday);
    },
    next: (date) => date.getTime() + 7 * DAY,
  },
  month: {
    most: 24,
    floor: (date) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth()),
    next: (date) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1),
  },
  year: {
    most: Infinity,
    floor: (date) => Date.UTC(date.getUTCFullYear(), 0),
    next: (date) => Date.UTC(date.getUTCFullYear() + 1, 0),
  },
};

// The empty bars from one time to another. It stops when there is one too many, so days of many years cost nothing.
function emptyBars({ most, floor, next }, from, to) {
  const bars = [];
  let start = floor(new Date(from));
  while (start <= to && bars.length <= most) {
    bars.push({ start, n: 0 });
    start = next(new Date(start));
  }
  return bars;
}

// Groups dates by the smallest unit that keeps the chart readable, up to now and with the empty ones in between.
export function timeline(dates, now) {
  const times = dates.map((date) => new Date(date).getTime()).sort((a, b) => a - b);
  if (!times.length) return null;
  const end = Math.max(now.getTime(), times.at(-1));
  for (const [unit, rules] of Object.entries(UNITS)) {
    const bars = emptyBars(rules, times[0], end);
    if (bars.length > rules.most) continue;
    for (const time of times) bars.findLast((bar) => bar.start <= time).n++;
    return { unit, bars };
  }
}
