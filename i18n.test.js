import test from "node:test";
import assert from "node:assert/strict";
import { ACHIEVEMENTS } from "./progress.js";
import { TEXTS, pick } from "./i18n.js";

test("picks the first supported language and falls back to English", () => {
  assert.equal(pick(["es-ES", "en"]), "es");
  assert.equal(pick(["ja", "en-US", "es"]), "en");
  assert.equal(pick(["ja"]), "en");
  assert.equal(pick([]), "en");
});

test("every language has the same texts as English", () => {
  for (const texts of Object.values(TEXTS)) assert.deepEqual(Object.keys(texts).sort(), Object.keys(TEXTS.en).sort());
});

test("translations describe every achievement", () => {
  for (const [code, { how }] of Object.entries(TEXTS)) if (code !== "en") assert.deepEqual(Object.keys(how).sort(), ACHIEVEMENTS.map((a) => a.id).sort());
});

test("every language has a tip for each achievement", () => {
  for (const { tips } of Object.values(TEXTS)) assert.deepEqual(Object.keys(tips).sort(), ACHIEVEMENTS.map((a) => a.id).sort());
});

test("the tips do not ask anyone to stage an achievement", () => {
  for (const [code, { how, tips }] of Object.entries(TEXTS)) {
    assert.match(tips.quickdraw, /Do not open|No abras|N'ouvre pas|Non aprire|Não abras/, code);
    assert.match(tips.yolo, /Do not skip|No te saltes|Ne saute pas|Non saltare|Não saltes/, code);
    // GitHub's own record of this badge says "Merged without a review".
    assert.match(how.yolo ?? ACHIEVEMENTS.find((a) => a.id === "yolo").how, /without a review|sin revisión|sans relecture|senza revisione|sem revisão/, code);
  }
});

test("Finishing Touch is about GitHub's own interface", () => {
  // GitHub's text for this badge: "authored merged pull requests that improved GitHub's UI quality".
  for (const [code, { how, tips }] of Object.entries(TEXTS)) {
    assert.match(how["finishing-touch"] ?? ACHIEVEMENTS.find((a) => a.id === "finishing-touch").how, /GitHub/, code);
    assert.match(tips["finishing-touch"], /its own interface|su propia interfaz|sa propre interface|la sua interfaccia|a sua própria interface/, code);
  }
});
