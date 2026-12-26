// The picture for the README of a profile, and the line that shows it there.
// A phone shows a README in less than 300 px, where the texts of the wide picture are too small to read.
import { SITE, byHandNote, dayNote, drawAchievement, newPicture, publicNote, sizeToFit, widthOf } from "./drawing.js";
import { t } from "./i18n.js";
import { ACHIEVEMENTS, known, summary } from "./progress.js";

// The width at which a computer shows it. The picture has more pixels, to be sharp on any screen.
const WIDTH = 360;
const SCALE = 3;
const LEFT = 16;
const TEXT_WIDTH = WIDTH - 2 * LEFT;
const LOGIN = { weight: 800, size: 30, max: TEXT_WIDTH };

// One column.
const FIRST_ROW = 142;
const ROW_HEIGHT = 66;
const ROW = {
  name: { size: 18, max: 200 },
  tier: { size: 16, max: 112 },
  bar: { width: TEXT_WIDTH, height: 10, below: 9 },
  text: { size: 16, below: 38 },
};

const NOTE = { size: 16, lineHeight: 21 };
const FIRST_NOTE = FIRST_ROW + ACHIEVEMENTS.length * ROW_HEIGHT + 6;

// Splits a text in lines that fit in the picture.
function linesOf(text) {
  const lines = [];
  for (const word of text.split(" ")) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && widthOf(longer, NOTE) <= TEXT_WIDTH) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

// Draws the progress in one column, with letters that can be read on a phone.
export function drawReadmeCard(view, { dark }) {
  const notes = [publicNote(view), byHandNote(view), dayNote(), SITE].filter(Boolean).flatMap(linesOf);
  const height = FIRST_NOTE + notes.length * NOTE.lineHeight;
  const picture = newPicture({ width: WIDTH, height, scale: SCALE, dark });
  const { canvas, color, write } = picture;
  const soft = { fill: color.soft, max: TEXT_WIDTH };

  write(view.login, LEFT, 46, sizeToFit(view.login, LOGIN), LOGIN);
  const { unlocked, unknown } = summary(view);
  write(t.total(unlocked, ACHIEVEMENTS.length), LEFT, 76, 18, { weight: 700, max: TEXT_WIDTH });
  if (unknown) write(t.missingCounts(unknown), LEFT, 98, 16, soft);

  ACHIEVEMENTS.forEach((achievement, i) => {
    const place = { x: LEFT, y: FIRST_ROW + i * ROW_HEIGHT };
    drawAchievement(picture, achievement, known(achievement, view), place, ROW);
  });
  notes.forEach((line, i) => write(line, LEFT, FIRST_NOTE + i * NOTE.lineHeight, NOTE.size, soft));
  return canvas;
}

// Not the name of the wide picture: without the width of the line below, this one would fill the README of a computer.
export const readmeFile = (login) => `badgebar-${login}-readme.png`;

export function readmeLine(login) {
  const image = `<img src="${readmeFile(login)}" width="${WIDTH}" alt="${t.readmeAlt}">`;
  return `<a href="https://${SITE}/?user=${login}">${image}</a>`;
}
