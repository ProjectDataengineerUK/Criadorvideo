import { test } from "node:test";
import assert from "node:assert/strict";
import { simulatePipeline } from "../src/planner.ts";
import { STEPS } from "@bfs/core";

test("happy path visits every step and reaches finalize (AT-001)", () => {
  const { order, done, reachedFinalize } = simulatePipeline();
  assert.equal(reachedFinalize, true);
  for (const s of STEPS) {
    assert.ok(done.has(s), `step não concluído: ${s}`);
  }
  // ordering invariants
  assert.ok(order.indexOf("script") < order.indexOf("audit"));
  assert.ok(order.indexOf("storyboard") < order.indexOf("images"));
  assert.ok(order.indexOf("storyboard") < order.indexOf("tts"));
  assert.ok(order.indexOf("tts") < order.indexOf("captions"));
  assert.ok(order.indexOf("render") > order.indexOf("images"));
  assert.ok(order.indexOf("render") > order.indexOf("captions"));
  assert.ok(order.indexOf("finalize") === order.length - 1);
});

test("render waits for the join (images + tts + captions)", () => {
  const { order } = simulatePipeline();
  const renderAt = order.indexOf("render");
  assert.ok(order.indexOf("images") < renderAt);
  assert.ok(order.indexOf("tts") < renderAt);
  assert.ok(order.indexOf("captions") < renderAt);
});

test("audit failure loops back to script then still completes (AT-002)", () => {
  const { order, reachedFinalize } = simulatePipeline({ auditFailures: 2 });
  assert.equal(reachedFinalize, true);
  // script aparece mais de uma vez por causa do loop de regeneração
  const scriptCount = order.filter((s) => s === "script").length;
  assert.ok(scriptCount >= 2, `esperava re-script, vi ${scriptCount}`);
});

test("pipeline terminates (no infinite cycles)", () => {
  const { reachedFinalize } = simulatePipeline({ auditFailures: 1, maxIterations: 50 });
  assert.equal(reachedFinalize, true);
});
