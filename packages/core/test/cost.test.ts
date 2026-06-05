import { test } from "node:test";
import assert from "node:assert/strict";
import {
  totalCost,
  exceedsCeiling,
  remainingBudget,
  formatUsd,
  COST_CEILING_CENTS,
} from "../src/cost.ts";
import {
  countWords,
  wordCountOk,
  SCRIPT_MIN_WORDS,
  SCRIPT_MAX_WORDS,
} from "../src/wordcount.ts";

test("ceiling is ~US$2", () => {
  assert.equal(COST_CEILING_CENTS, 200);
});

test("totalCost sums entries", () => {
  const entries = [
    { step: "script", costCents: 80 },
    { step: "tts", costCents: 40 },
    { step: "images", costCents: 60 },
  ];
  assert.equal(totalCost(entries), 180);
  assert.equal(remainingBudget(entries), 20);
  assert.equal(exceedsCeiling(entries), false);
});

test("exceedsCeiling flags overspend (AT-009)", () => {
  const entries = [{ step: "images", costCents: 210 }];
  assert.equal(exceedsCeiling(entries), true);
  assert.equal(remainingBudget(entries), -10);
});

test("formatUsd renders dollars", () => {
  assert.equal(formatUsd(200), "$2.00");
  assert.equal(formatUsd(180), "$1.80");
});

test("word range is 1800-2200", () => {
  assert.equal(SCRIPT_MIN_WORDS, 1800);
  assert.equal(SCRIPT_MAX_WORDS, 2200);
});

test("countWords handles whitespace and empty", () => {
  assert.equal(countWords(""), 0);
  assert.equal(countWords("   "), 0);
  assert.equal(countWords("one two   three\nfour"), 4);
});

test("wordCountOk enforces range (AT-002)", () => {
  assert.equal(wordCountOk("word ".repeat(1500)), false);
  assert.equal(wordCountOk("word ".repeat(2000)), true);
  assert.equal(wordCountOk("word ".repeat(2500)), false);
});
