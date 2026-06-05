import { test } from "node:test";
import assert from "node:assert/strict";
import {
  traditionFor,
  scriptureSource,
  profileFor,
  THUMBNAIL_LANGUAGE,
} from "../src/language.ts";
import { sceneImagePrompt, STYLE_SUFFIX } from "../src/style.ts";
import { buildScriptUserMessage } from "../src/master.ts";

test("arabic maps to quran, others to bible (AT-004)", () => {
  assert.equal(traditionFor("ar"), "quran");
  assert.equal(traditionFor("ar-SA"), "quran");
  assert.equal(traditionFor("pt"), "bible");
  assert.equal(traditionFor("pt-BR"), "bible");
  assert.equal(traditionFor("ko"), "bible");
});

test("unknown language falls back to bible/pt", () => {
  assert.equal(profileFor("xx").tradition, "bible");
  assert.equal(profileFor("xx").code, "pt");
});

test("scriptureSource text matches tradition", () => {
  assert.match(scriptureSource("quran"), /Alcorão/);
  assert.match(scriptureSource("bible"), /Bíblia/);
});

test("thumbnail language is always english", () => {
  assert.equal(THUMBNAIL_LANGUAGE, "en");
});

test("sceneImagePrompt appends fixed style suffix (AT-006)", () => {
  const p = sceneImagePrompt("wise king at a market", "King Solomon");
  assert.ok(p.startsWith("wise king at a market, King Solomon"));
  assert.ok(p.endsWith(STYLE_SUFFIX));
  assert.ok(p.includes("warm amber and gold color palette"));
});

test("sceneImagePrompt works without a character", () => {
  const p = sceneImagePrompt("ancient granary full of grain");
  assert.ok(p.startsWith("ancient granary full of grain, "));
  assert.ok(p.endsWith(STYLE_SUFFIX));
});

test("script user message injects anti-repetition constraints (AT-005)", () => {
  const msg = buildScriptUserMessage({
    title: "A Lei Financeira de José",
    language: "pt",
    scriptureSource: "Bíblia",
    usedVerses: ["Provérbios 21:5"],
    usedCharacters: ["Salomão"],
    usedCtas: [],
    usedIntros: [],
  });
  assert.ok(msg.includes("Provérbios 21:5"));
  assert.ok(msg.includes("Salomão"));
  assert.ok(msg.includes("proibido repetir"));
  assert.ok(msg.includes("CTAs: nenhum ainda."));
});
