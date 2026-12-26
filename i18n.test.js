import test from "node:test";
import assert from "node:assert/strict";
import { ACHIEVEMENTS } from "./progress.js";
import { TEXTS, pickLanguage } from "./i18n.js";

const IDS = ACHIEVEMENTS.map(({ id }) => id).sort();
const keysOf = (texts) => Object.keys(texts).sort();
// The achievements in English are described in progress.js.
const howOf = (texts, id) => texts.how[id] ?? ACHIEVEMENTS.find((achievement) => achievement.id === id).how;

test("picks the first supported language and falls back to English", () => {
  assert.equal(pickLanguage(["es-ES", "en"]), "es");
  assert.equal(pickLanguage(["ja", "en-US", "es"]), "en");
  assert.equal(pickLanguage(["ja"]), "en");
  assert.equal(pickLanguage([]), "en");
});

test("every language has the same texts as English", () => {
  for (const texts of Object.values(TEXTS)) assert.deepEqual(keysOf(texts), keysOf(TEXTS.en));
});

test("translations describe every achievement", () => {
  const { en, ...translations } = TEXTS;
  for (const { how } of Object.values(translations)) assert.deepEqual(keysOf(how), IDS);
});

test("every language has a tip for each achievement", () => {
  for (const { tips } of Object.values(TEXTS)) assert.deepEqual(keysOf(tips), IDS);
});

test("the tips do not ask anyone to stage an achievement", () => {
  const doNotOpen = /Do not open|No abras|N'ouvre pas|Non aprire|Não abras/;
  const doNotSkip = /Do not skip|No te saltes|Ne saute pas|Non saltare|Não saltes/;
  // GitHub's own record of this badge says "Merged without a review".
  const withoutReview = /without a review|sin revisión|sans relecture|senza revisione|sem revisão/;
  for (const [code, texts] of Object.entries(TEXTS)) {
    assert.match(texts.tips.quickdraw, doNotOpen, code);
    assert.match(texts.tips.yolo, doNotSkip, code);
    assert.match(howOf(texts, "yolo"), withoutReview, code);
  }
});

test("Finishing Touch is about GitHub's own interface", () => {
  // GitHub's text for this badge: "authored merged pull requests that improved GitHub's UI quality".
  const ownInterface =
    /its own interface|su propia interfaz|sa propre interface|la sua interfaccia|a sua própria interface/;
  for (const [code, texts] of Object.entries(TEXTS)) {
    assert.match(howOf(texts, "finishing-touch"), /GitHub/, code);
    assert.match(texts.tips["finishing-touch"], ownInterface, code);
  }
});
