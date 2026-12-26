import { showDay, showNumber, tierInText, tierName } from "./format.js";
import { today } from "./history.js";
import { t } from "./i18n.js";
import { ACHIEVEMENTS, hasTiers, known, progress, summary } from "./progress.js";

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const COLORS = {
  light: { bg: "#fff7e8", ink: "#2a1630", soft: "#6d5872", track: "#f0dfc8", bar: "#5a9600", gold: "#c98a00" },
  dark: { bg: "#1c1420", ink: "#fbeedd", soft: "#bda9bf", track: "#35283b", bar: "#b4f03c", gold: "#ffcc33" },
};

// The size that social networks show whole.
const WIDTH = 1200;
const HEIGHT = 630;
const LEFT = 60;
const RIGHT = WIDTH - LEFT;
const LOGIN = { weight: 800, size: 60, max: 720 };

// Two columns of four achievements.
const ROWS = 4;
const SECOND_COLUMN = 630;
const FIRST_ROW = 176;
const ROW_HEIGHT = 100;
const BAR_WIDTH = 510;
const BAR_HEIGHT = 16;

const fontOf = (weight, size) => `${weight} ${size}px ${FONT}`;

// The size at which a text fits in a width. A canvas would squeeze its letters instead, and a long name is not readable.
function sizeToFit(context, text, { weight, size, max }) {
  context.font = fontOf(weight, size);
  const { width } = context.measureText(text);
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
  const bar = (x, y, width, paint) => {
    context.fillStyle = paint;
    context.beginPath();
    context.roundRect(x, y, width, BAR_HEIGHT, BAR_HEIGHT / 2);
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

function drawAchievement(achievement, now, { x, y }, color, { write, bar }) {
  const { count } = now;
  const { level, next, percent } = progress(achievement.tiers, count);
  write(achievement.name + (isByHand(achievement, now) ? " *" : ""), x, y, 26, { weight: 700, max: 350 });
  if (level) {
    const tier = hasTiers(achievement) ? tierName(level - 1) : t.unlocked;
    write(tier, x + BAR_WIDTH, y, 24, { weight: 700, align: "right", max: 150 });
  }
  bar(x, y + 14, BAR_WIDTH, color.track);
  const isGold = hasTiers(achievement) && next === null;
  // At least as wide as its round ends.
  const width = Math.max(BAR_HEIGHT, (BAR_WIDTH / 100) * percent);
  if (percent) bar(x, y + 14, width, isGold ? color.gold : color.bar);
  const text = count === undefined ? t.blank : rest(achievement, now);
  write(text, x, y + 56, 20, { fill: color.soft, max: BAR_WIDTH });
}

// Draws the progress as a picture.
export function drawCard(view, { dark }) {
  const color = dark ? COLORS.dark : COLORS.light;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  const { write, bar } = tools(context, color);
  const soft = { fill: color.soft };

  context.fillStyle = color.bg;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const loginSize = sizeToFit(context, view.login, LOGIN);
  write(view.login, LEFT, 100, loginSize, LOGIN);
  const { unlocked, unknown } = summary(view);
  write(t.total(unlocked, ACHIEVEMENTS.length), RIGHT, 88, 32, { weight: 700, align: "right", max: 330 });
  if (unknown) write(t.missingCounts(unknown), RIGHT, 120, 20, { ...soft, align: "right", max: 330 });

  ACHIEVEMENTS.forEach((achievement, i) => {
    const place = { x: i < ROWS ? LEFT : SECOND_COLUMN, y: FIRST_ROW + (i % ROWS) * ROW_HEIGHT };
    drawAchievement(achievement, known(achievement, view), place, color, { write, bar });
  });

  const lowered = ACHIEVEMENTS.filter((achievement) => achievement.auto && !known(achievement, view).isFloor);
  if (lowered.length) {
    const names = lowered.map(({ name }) => name).join(", ");
    write(`${names}: ${t.lower}`, LEFT, 574, 20, { ...soft, max: 1080 });
  }
  if (ACHIEVEMENTS.some((achievement) => isByHand(achievement, known(achievement, view)))) {
    write("* " + t.typed, LEFT, 602, 20, { ...soft, max: 600 });
  }
  // An image stays where it is put, and its numbers get old.
  write(`${showDay(today())} · eyestechno.github.io/badgebar`, RIGHT, 602, 20, { ...soft, align: "right", max: 440 });
  return canvas;
}
