import { test } from "node:test";
import assert from "node:assert/strict";
import {
  msToSrtTimestamp,
  buildCues,
  cuesToSrt,
  buildSrt,
  type CaptionSegment,
} from "../src/captions.ts";

test("msToSrtTimestamp formats HH:MM:SS,mmm", () => {
  assert.equal(msToSrtTimestamp(0), "00:00:00,000");
  assert.equal(msToSrtTimestamp(4500), "00:00:04,500");
  assert.equal(msToSrtTimestamp(3_661_234), "01:01:01,234");
  assert.equal(msToSrtTimestamp(-50), "00:00:00,000");
});

const segments: CaptionSegment[] = [
  { markName: "s0", text: "A maioria acredita que precisa ganhar mais." },
  { markName: "s1", text: "Mas o problema e como administra o que ja tem." },
  { markName: "s2", text: "Salomao entendeu isso." },
];

const timepoints = [
  { markName: "s0", timeSeconds: 0 },
  { markName: "s1", timeSeconds: 4.5 },
  { markName: "s2", timeSeconds: 8 },
];

test("buildCues maps timepoints to start/end (AT-007)", () => {
  const cues = buildCues(segments, timepoints, 11_000);
  assert.equal(cues.length, 3);
  assert.deepEqual(cues[0], {
    index: 1,
    startMs: 0,
    endMs: 4500,
    text: "A maioria acredita que precisa ganhar mais.",
  });
  assert.equal(cues[1]?.startMs, 4500);
  assert.equal(cues[1]?.endMs, 8000);
  assert.equal(cues[2]?.startMs, 8000);
  assert.equal(cues[2]?.endMs, 11_000);
});

test("buildSrt produces valid SRT blocks", () => {
  const srt = buildSrt(segments, timepoints, 11_000);
  assert.match(srt, /^1\n00:00:00,000 --> 00:00:04,500\n/);
  assert.ok(srt.includes("2\n00:00:04,500 --> 00:00:08,000\n"));
  assert.equal(cuesToSrt(buildCues(segments, timepoints, 11_000)), srt);
});

test("segments without timepoints are skipped", () => {
  const cues = buildCues(
    [...segments, { markName: "missing", text: "no time" }],
    timepoints,
    11_000,
  );
  assert.equal(cues.length, 3);
});
