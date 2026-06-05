import { test } from "node:test";
import assert from "node:assert/strict";
import {
  nextSteps,
  resolveTransitions,
  canRender,
  FIRST_STEP,
  type Step,
} from "../src/steps.ts";

function doneSet(steps: Step[]) {
  const s = new Set<Step>(steps);
  return { isDone: (step: Step) => s.has(step) };
}

test("first step is analyze", () => {
  assert.equal(FIRST_STEP, "analyze");
});

test("linear path before fan-out", () => {
  assert.deepEqual(nextSteps("analyze"), ["strategize"]);
  assert.deepEqual(nextSteps("strategize"), ["script"]);
  assert.deepEqual(nextSteps("script"), ["audit"]);
});

test("audit loops back to script when it fails", () => {
  assert.deepEqual(nextSteps("audit", { auditPassed: false }), ["script"]);
});

test("audit advances to seo when it passes", () => {
  assert.deepEqual(nextSteps("audit", { auditPassed: true }), ["seo"]);
});

test("storyboard fans out to images and tts", () => {
  assert.deepEqual(nextSteps("storyboard"), ["images", "tts"]);
});

test("tts leads to captions", () => {
  assert.deepEqual(nextSteps("tts"), ["captions"]);
});

test("render only when images, tts and captions are done", () => {
  assert.equal(canRender(doneSet(["images", "tts"])), false);
  assert.equal(canRender(doneSet(["images", "tts", "captions"])), true);
});

test("join: finishing tts does not trigger render (captions pending)", () => {
  const done = doneSet(["storyboard", "tts"]);
  assert.deepEqual(resolveTransitions("tts", {}, done), ["captions"]);
});

test("join: finishing captions triggers render when images already done", () => {
  const done = doneSet(["images", "tts", "captions"]);
  assert.deepEqual(resolveTransitions("captions", {}, done), ["render"]);
});

test("join: finishing images waits when tts/captions not done", () => {
  const done = doneSet(["images"]);
  assert.deepEqual(resolveTransitions("images", {}, done), []);
});

test("render advances to finalize", () => {
  assert.deepEqual(nextSteps("render"), ["finalize"]);
  assert.deepEqual(nextSteps("finalize"), []);
});
