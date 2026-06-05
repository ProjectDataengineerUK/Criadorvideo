import type { Cue, TtsTimepoint } from "@bfs/core";

function pad(n: number, width: number): string {
  return n.toString().padStart(width, "0");
}

export function msToSrtTimestamp(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const hours = Math.floor(clamped / 3_600_000);
  const minutes = Math.floor((clamped % 3_600_000) / 60_000);
  const seconds = Math.floor((clamped % 60_000) / 1000);
  const millis = clamped % 1000;
  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(seconds, 2)},${pad(millis, 3)}`;
}

export interface CaptionSegment {
  text: string;
  markName: string;
}

export function buildCues(
  segments: CaptionSegment[],
  timepoints: TtsTimepoint[],
  totalDurationMs: number,
): Cue[] {
  const timeByMark = new Map<string, number>();
  for (const tp of timepoints) {
    timeByMark.set(tp.markName, Math.round(tp.timeSeconds * 1000));
  }

  const cues: Cue[] = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg === undefined) continue;
    const startMs = timeByMark.get(seg.markName);
    if (startMs === undefined) continue;

    const nextSeg = segments[i + 1];
    const nextStart =
      nextSeg !== undefined ? timeByMark.get(nextSeg.markName) : undefined;
    const endMs = nextStart ?? totalDurationMs;

    cues.push({
      index: cues.length + 1,
      startMs,
      endMs: Math.max(startMs, endMs),
      text: seg.text.trim(),
    });
  }
  return cues;
}

export function cuesToSrt(cues: Cue[]): string {
  return cues
    .map((cue) => {
      const start = msToSrtTimestamp(cue.startMs);
      const end = msToSrtTimestamp(cue.endMs);
      return `${cue.index}\n${start} --> ${end}\n${cue.text}\n`;
    })
    .join("\n");
}

export function buildSrt(
  segments: CaptionSegment[],
  timepoints: TtsTimepoint[],
  totalDurationMs: number,
): string {
  return cuesToSrt(buildCues(segments, timepoints, totalDurationMs));
}
