import { lang, t } from "./i18n.js";
import { ACHIEVEMENTS, TIERS, progress } from "./progress.js";

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const COLORS = {
  light: { bg: "#fff7e8", ink: "#2a1630", soft: "#6d5872", track: "#f0dfc8", bar: "#5a9600", gold: "#c98a00" },
  dark: { bg: "#1c1420", ink: "#fbeedd", soft: "#bda9bf", track: "#35283b", bar: "#b4f03c", gold: "#ffcc33" },
};

// Draws the progress as a 1200 x 630 picture, the size social networks show whole.
export function drawCard({ login, known, dark }) {
  const color = COLORS[dark ? "dark" : "light"], canvas = document.createElement("canvas"), c = canvas.getContext("2d");
  canvas.width = 1200; canvas.height = 630;
  const write = (text, x, y, size, { fill = color.ink, weight = 400, align = "left", max } = {}) => {
    c.font = `${weight} ${size}px ${FONT}`; c.fillStyle = fill; c.textAlign = align;
    c.fillText(text, x, y, max);
  };
  const bar = (x, y, width, fill) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, width, 16, 8); c.fill(); };
  c.fillStyle = color.bg; c.fillRect(0, 0, 1200, 630);
  write(login, 60, 100, 60, { weight: 800, max: 720 });
  const all = ACHIEVEMENTS.map(known), amounts = all.map(({ n }) => n), blank = amounts.filter((n) => n === undefined).length;
  write(t.total(ACHIEVEMENTS.filter((a, i) => amounts[i] >= a.tiers[0]).length, ACHIEVEMENTS.length), 1140, 88, 32, { weight: 700, align: "right", max: 330 });
  if (blank) write(t.missingCounts(blank), 1140, 120, 20, { fill: color.soft, align: "right", max: 330 });
  ACHIEVEMENTS.forEach((a, i) => {
    const x = i < 4 ? 60 : 630, y = 176 + (i % 4) * 100, { n, floor } = all[i], p = progress(a.tiers, n), many = a.tiers.length > 1;
    write(a.name + (a.auto && !floor ? "" : " *"), x, y, 26, { weight: 700, max: 350 });
    if (p.level) write(many ? t.tiers[TIERS[p.level - 1]] : t.unlocked, x + 510, y, 24, { weight: 700, align: "right", max: 150 });
    bar(x, y + 14, 510, color.track);
    if (n === undefined) { write(t.blank, x, y + 56, 20, { fill: color.soft, max: 510 }); return; }
    if (p.percent) bar(x, y + 14, Math.max(16, 5.1 * p.percent), many && p.next === null ? color.gold : color.bar);
    const left = many ? (p.next === null ? (floor ? t.all : n.toLocaleString(lang)) : t.left(p.percent, p.left, t.tiers[TIERS[p.level]].toLowerCase(), a.auto || floor)) : p.next === null ? "" : t.left(p.percent, p.left, "");
    write(left, x, y + 56, 20, { fill: color.soft, max: 510 });
  });
  const open = ACHIEVEMENTS.filter((a, i) => a.auto && !all[i].floor);
  if (open.length) write(open.map((a) => a.name).join(", ") + ": " + t.lower, 60, 574, 20, { fill: color.soft, max: 1080 });
  write("* " + t.typed, 60, 602, 20, { fill: color.soft, max: 600 });
  write("eyestechno.github.io/badgebar", 1140, 602, 20, { fill: color.soft, align: "right", max: 440 });
  return canvas;
}
