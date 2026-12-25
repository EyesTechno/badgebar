const DAY = 864e5;
// The start of the day, week (Monday), month or year of a date, and of the one after it, all in UTC as GitHub does.
const UNITS = {
  day: { most: 14, floor: (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), next: (d) => +d + DAY },
  week: { most: 14, floor: (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)), next: (d) => +d + 7 * DAY },
  month: { most: 24, floor: (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth()), next: (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1) },
  year: { most: Infinity, floor: (d) => Date.UTC(d.getUTCFullYear(), 0), next: (d) => Date.UTC(d.getUTCFullYear() + 1, 0) },
};

// Groups dates by the smallest unit that keeps the chart readable, up to now and with the empty ones in between.
export function timeline(dates, now) {
  const times = dates.map((d) => +new Date(d)).sort((a, b) => a - b);
  if (!times.length) return null;
  for (const [unit, { most, floor, next }] of Object.entries(UNITS)) {
    const bars = [], end = Math.max(+now, times.at(-1));
    for (let start = floor(new Date(times[0])); start <= end && bars.length <= most; start = next(new Date(start))) bars.push({ start, n: 0 });
    if (bars.length > most) continue;
    for (const time of times) bars.findLast((bar) => bar.start <= time).n++;
    return { unit, bars };
  }
}
