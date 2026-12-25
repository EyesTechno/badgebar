import { lang, t } from "./i18n.js";
import { el } from "./dom.js";
import { toDate } from "./history.js";

export const showDay = (day) => toDate(day).toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const svg = (tag, attributes, ...kids) => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) e.setAttribute(name, value);
  e.append(...kids);
  return e;
};

// A line with a dot for each saved day. The sentence under it says the same in words.
export function lineChart(points) {
  const first = points[0], last = points.at(-1), number = (n) => n.toLocaleString(lang);
  if (points.length < 2) return [el("p", { textContent: t.since(showDay(first.day)) })];
  const from = +toDate(first.day), to = +toDate(last.day), all = points.map((p) => p.n), low = Math.min(...all), high = Math.max(...all);
  const left = 12 + 7 * Math.max(number(low).length, number(high).length), right = 312, top = 12, bottom = 92;
  const x = (p) => left + ((+toDate(p.day) - from) / (to - from)) * (right - left);
  const y = (n) => (high === low ? (top + bottom) / 2 : bottom - ((n - low) / (high - low)) * (bottom - top));
  const words = t.trend(number(first.n), showDay(first.day), number(last.n), showDay(last.day));
  const grid = [...new Set([low, high])].flatMap((n) => [svg("line", { class: "grid", x1: left, x2: right, y1: y(n), y2: y(n) }), svg("text", { x: left - 8, y: y(n) + 4, "text-anchor": "end" }, number(n))]);
  const chart = svg("svg", { class: "chart", viewBox: "0 0 320 116", role: "img", "aria-label": words },
    ...grid,
    svg("polyline", { points: points.map((p) => `${x(p).toFixed(1)},${y(p.n).toFixed(1)}`).join(" ") }),
    ...points.map((p) => svg("circle", { cx: x(p).toFixed(1), cy: y(p.n).toFixed(1), r: points.length > 40 ? 2 : 4 }, svg("title", {}, `${showDay(p.day)}: ${number(p.n)}`))),
    svg("text", { x: left, y: 111 }, showDay(first.day)), svg("text", { x: right, y: 111, "text-anchor": "end" }, showDay(last.day)));
  return [chart, el("p", { textContent: words })];
}

const LABEL = { month: { month: "short", year: "numeric" }, year: { year: "numeric" } };

// A bar for each day, week, month or year. Its label lists them all, for people who cannot see it.
export function barChart({ unit, bars }) {
  const number = (n) => n.toLocaleString(lang), high = Math.max(...bars.map((bar) => bar.n));
  const name = (bar) => new Date(bar.start).toLocaleDateString(lang, { ...(LABEL[unit] || { day: "numeric", month: "short", year: "numeric" }), timeZone: "UTC" });
  const left = 12 + 7 * number(high).length, right = 312, top = 12, bottom = 92, slot = (right - left) / bars.length, wide = Math.min(24, slot - 2);
  const rects = bars.map((bar, i) => {
    const tall = (bar.n / high) * (bottom - top);
    return svg("g", {}, svg("title", {}, `${name(bar)}: ${number(bar.n)}`),
      svg("rect", { class: "hit", x: left + i * slot, y: top, width: slot, height: bottom - top }),
      svg("rect", { x: (left + i * slot + (slot - wide) / 2).toFixed(1), y: (bottom - tall).toFixed(1), width: wide.toFixed(1), height: tall.toFixed(1), rx: Math.min(3, tall / 2) }));
  });
  return svg("svg", { class: "chart", viewBox: "0 0 320 116", role: "img", "aria-label": bars.map((bar) => `${name(bar)}: ${number(bar.n)}`).join(", ") },
    ...[[high, top], [0, bottom]].flatMap(([n, y]) => [svg("line", { class: "grid", x1: left, x2: right, y1: y, y2: y }), svg("text", { x: left - 8, y: y + 4, "text-anchor": "end" }, number(n))]),
    ...rects,
    svg("text", { x: left, y: 111 }, name(bars[0])), ...(bars.length > 1 ? [svg("text", { x: right, y: 111, "text-anchor": "end" }, name(bars.at(-1)))] : []));
}
