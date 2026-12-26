import { el } from "./dom.js";
import { showDate, showDay, showNumber } from "./format.js";
import { toDate } from "./history.js";
import { t } from "./i18n.js";

// Both charts are drawn on 320 x 116, with the numbers on the left and the first and last day below.
const VIEW = "0 0 320 116";
const RIGHT = 312;
const TOP = 12;
const BOTTOM = 92;
const DAYS_Y = 111;
const MANY_POINTS = 40;

function svg(tag, attributes, ...children) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

const chart = (label, ...children) =>
  svg("svg", { class: "chart", viewBox: VIEW, role: "img", "aria-label": label }, ...children);

// Where the drawing starts, after the widest number.
const leftFor = (...numbers) => 12 + 7 * Math.max(...numbers.map((number) => showNumber(number).length));

const gridLine = (left, y, number) => [
  svg("line", { class: "grid", x1: left, x2: RIGHT, y1: y, y2: y }),
  svg("text", { x: left - 8, y: y + 4, "text-anchor": "end" }, showNumber(number)),
];

const firstDay = (left, text) => svg("text", { x: left, y: DAYS_Y }, text);
const lastDay = (text) => svg("text", { x: RIGHT, y: DAYS_Y, "text-anchor": "end" }, text);

// A line with a dot for each saved day. The sentence under it says the same in words.
export function lineChart(points) {
  const first = points[0];
  const last = points.at(-1);
  if (points.length < 2) return [el("p", { textContent: t.since(showDay(first.day)) })];

  const start = toDate(first.day).getTime();
  const end = toDate(last.day).getTime();
  const low = Math.min(...points.map(({ n }) => n));
  const high = Math.max(...points.map(({ n }) => n));
  const left = leftFor(low, high);
  const x = (day) => left + ((toDate(day).getTime() - start) / (end - start)) * (RIGHT - left);
  const y = (n) => (high === low ? (TOP + BOTTOM) / 2 : BOTTOM - ((n - low) / (high - low)) * (BOTTOM - TOP));

  const dots = points.map(({ day, n }) => ({
    x: x(day).toFixed(1),
    y: y(n).toFixed(1),
    title: `${showDay(day)}: ${showNumber(n)}`,
  }));
  const radius = points.length > MANY_POINTS ? 2 : 4;
  const words = t.trend(showNumber(first.n), showDay(first.day), showNumber(last.n), showDay(last.day));
  const drawing = chart(
    words,
    ...[...new Set([low, high])].flatMap((n) => gridLine(left, y(n), n)),
    svg("polyline", { points: dots.map((dot) => `${dot.x},${dot.y}`).join(" ") }),
    ...dots.map((dot) => svg("circle", { cx: dot.x, cy: dot.y, r: radius }, svg("title", {}, dot.title))),
    firstDay(left, showDay(first.day)),
    lastDay(showDay(last.day)),
  );
  return [drawing, el("p", { textContent: words })];
}

// How to write the start of a bar. For days and weeks, the whole date.
const DATE_PARTS = { month: { month: "short", year: "numeric" }, year: { year: "numeric" } };

// A bar for each day, week, month or year. Its label lists them all, for people who cannot see it.
export function barChart({ unit, bars }) {
  const high = Math.max(...bars.map(({ n }) => n));
  const left = leftFor(high);
  const slot = (RIGHT - left) / bars.length;
  const width = Math.min(24, slot - 2);
  const dateOf = ({ start }) => showDate(new Date(start), DATE_PARTS[unit]);
  const titleOf = (bar) => `${dateOf(bar)}: ${showNumber(bar.n)}`;

  const drawBar = (bar, i) => {
    const height = (bar.n / high) * (BOTTOM - TOP);
    const slotX = left + i * slot;
    return svg(
      "g",
      {},
      svg("title", {}, titleOf(bar)),
      // The whole slot shows the title, also when the bar is too small to point at.
      svg("rect", { class: "hit", x: slotX, y: TOP, width: slot, height: BOTTOM - TOP }),
      svg("rect", {
        x: (slotX + (slot - width) / 2).toFixed(1),
        y: (BOTTOM - height).toFixed(1),
        width: width.toFixed(1),
        height: height.toFixed(1),
        rx: Math.min(3, height / 2),
      }),
    );
  };

  return chart(
    bars.map(titleOf).join(", "),
    ...gridLine(left, TOP, high),
    ...gridLine(left, BOTTOM, 0),
    ...bars.map(drawBar),
    firstDay(left, dateOf(bars[0])),
    ...(bars.length > 1 ? [lastDay(dateOf(bars.at(-1)))] : []),
  );
}
