// What the two pictures share: the colours, the texts and the bar of an achievement.
import { showDay, showNumber, tierInText, tierName } from "./format.js";
import { today } from "./history.js";
import { t } from "./i18n.js";
import { ACHIEVEMENTS, hasTiers, known, progress } from "./progress.js";

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const COLORS = {
  light: { bg: "#fff7e8", ink: "#2a1630", soft: "#6d5872", track: "#f0dfc8", bar: "#5a9600", gold: "#c98a00" },
  dark: { bg: "#1c1420", ink: "#fbeedd", soft: "#bda9bf", track: "#35283b", bar: "#b4f03c", gold: "#ffcc33" },
};

// Makes a picture with its background, and what writes and draws bars on it.
// "scale" is how many pixels of the picture there are in each unit of the sizes.
export function newPicture({ width, height, scale = 1, dark }) {
  const color = dark ? COLORS.dark : COLORS.light;
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const context = canvas.getContext("2d");
  context.scale(scale, scale);
  context.fillStyle = color.bg;
  context.fillRect(0, 0, width, height);
  return { canvas, color, ...tools(context, color) };
}

const fontOf = (weight, size) => `${weight} ${size}px ${FONT}`;

export function widthOf(text, { weight = 400, size }) {
  const context = document.createElement("canvas").getContext("2d");
  context.font = fontOf(weight, size);
  return context.measureText(text).width;
}

// The size at which a text fits in a width. A canvas would squeeze its letters instead, and a long name could not be
// read.
export function sizeToFit(text, { weight, size, max }) {
  const width = widthOf(text, { weight, size });
  return width > max ? Math.floor((size * max) / width) : size;
}

// Writes a text and draws a bar, each with a single call.
function tools(context, color) {
  const write = (text, x, y, size, { fill = color.ink, weight = 400, align = "left", max } = {}) => {
    context.font = fontOf(weight, size);
    context.fillStyle = fill;
    context.textAlign = align;
    context.fillText(text, x, y, max);
  };
  const bar = (x, y, { width, height }, paint) => {
    context.fillStyle = paint;
    context.beginPath();
    context.roundRect(x, y, width, height, height / 2);
    context.fill();
  };
  return { write, bar };
}

// Whether the person gave the count or the tier. What nobody filled in is not by hand.
const isByHand = ({ auto }, { count, isFloor }) => isFloor || (!auto && count !== undefined);

// What goes under a bar.
function rest(achievement, { count, isFloor, isAtMost }) {
  const { level, next, left, percent } = progress(achievement.tiers, count);
  if (!hasTiers(achievement)) return next === null ? "" : t.left(percent, left, "");
  if (next !== null) return t.left(percent, left, tierInText(level), isAtMost);
  return isFloor ? t.all : showNumber(count);
}

// "row" has the sizes of the bar and of the texts, and how far below the name they are.
export function drawAchievement({ write, bar, color }, achievement, now, { x, y }, row) {
  const { count } = now;
  const { level, next, percent } = progress(achievement.tiers, count);
  const { width, height } = row.bar;
  write(achievement.name + (isByHand(achievement, now) ? " *" : ""), x, y, row.name.size, { weight: 700, ...row.name });
  if (level) {
    const tier = hasTiers(achievement) ? tierName(level - 1) : t.unlocked;
    write(tier, x + width, y, row.tier.size, { weight: 700, align: "right", ...row.tier });
  }
  bar(x, y + row.bar.below, row.bar, color.track);
  const isGold = hasTiers(achievement) && next === null;
  // At least as wide as its round ends.
  const done = Math.max(height, (width / 100) * percent);
  if (percent) bar(x, y + row.bar.below, { width: done, height }, isGold ? color.gold : color.bar);
  const text = count === undefined ? t.blank : rest(achievement, now);
  write(text, x, y + row.text.below, row.text.size, { fill: color.soft, max: width });
}

// The notes of a picture, empty when they are not needed.
export function publicNote(view) {
  const lowered = ACHIEVEMENTS.filter((achievement) => achievement.auto && !known(achievement, view).isFloor);
  return lowered.length ? `${lowered.map(({ name }) => name).join(", ")}: ${t.lower}` : "";
}

export const byHandNote = (view) =>
  ACHIEVEMENTS.some((achievement) => isByHand(achievement, known(achievement, view))) ? "* " + t.typed : "";

// An image stays where it is put, and its numbers get old.
export const dayNote = () => showDay(today());

// Where to see the numbers of today.
export const SITE = "eyestechno.github.io/badgebar";
