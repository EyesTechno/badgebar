import { SITE, byHandNote, dayNote, drawAchievement, newPicture, publicNote, sizeToFit } from "./drawing.js";
import { t } from "./i18n.js";
import { ACHIEVEMENTS, known, summary } from "./progress.js";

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
const ROW = {
  name: { size: 26, max: 350 },
  tier: { size: 24, max: 150 },
  bar: { width: 510, height: 16, below: 14 },
  text: { size: 20, below: 56 },
};

// Draws the progress as a picture.
export function drawCard(view, { dark }) {
  const picture = newPicture({ width: WIDTH, height: HEIGHT, dark });
  const { canvas, color, write } = picture;
  const soft = { fill: color.soft };

  write(view.login, LEFT, 100, sizeToFit(view.login, LOGIN), LOGIN);
  const { unlocked, unknown } = summary(view);
  write(t.total(unlocked, ACHIEVEMENTS.length), RIGHT, 88, 32, { weight: 700, align: "right", max: 330 });
  if (unknown) write(t.missingCounts(unknown), RIGHT, 120, 20, { ...soft, align: "right", max: 330 });

  ACHIEVEMENTS.forEach((achievement, i) => {
    const place = { x: i < ROWS ? LEFT : SECOND_COLUMN, y: FIRST_ROW + (i % ROWS) * ROW_HEIGHT };
    drawAchievement(picture, achievement, known(achievement, view), place, ROW);
  });

  write(publicNote(view), LEFT, 574, 20, { ...soft, max: 1080 });
  write(byHandNote(view), LEFT, 602, 20, { ...soft, max: 600 });
  write(`${dayNote()} · ${SITE}`, RIGHT, 602, 20, { ...soft, align: "right", max: 440 });
  return canvas;
}
