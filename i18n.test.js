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
