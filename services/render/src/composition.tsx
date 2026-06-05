import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { Cue } from "@bfs/core";

export interface SceneProps {
  imageUrl: string;
  durationFrames: number;
}

export interface VideoProps {
  scenes: Array<{ imageUrl: string; durationMs: number }>;
  audioUrl: string;
  cues: Cue[];
  fps: number;
}

function Caption({ cues }: { cues: Cue[] }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const nowMs = (frame / fps) * 1000;
  const active = cues.find((c) => c.startMs <= nowMs && nowMs < c.endMs);
  if (!active) return null;
  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: 60,
      }}
    >
      <div
        style={{
          background: "rgba(0,0,0,0.65)",
          color: "#fff",
          fontSize: 42,
          fontFamily: "sans-serif",
          fontWeight: 700,
          padding: "10px 28px",
          borderRadius: 8,
          maxWidth: "85%",
          textAlign: "center",
          lineHeight: 1.35,
        }}
      >
        {active.text}
      </div>
    </AbsoluteFill>
  );
}

function SceneImage({ imageUrl, durationFrames }: SceneProps) {
  const frame = useCurrentFrame();
  const scale = interpolate(frame, [0, durationFrames], [1, 1.12], {
    extrapolateRight: "clamp",
  });
  return (
    <AbsoluteFill>
      <Img
        src={imageUrl}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: `scale(${scale})`,
          transformOrigin: "center",
        }}
      />
    </AbsoluteFill>
  );
}

export function BibleFinanceVideo({ scenes, audioUrl, cues, fps }: VideoProps) {
  let startFrame = 0;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Audio src={audioUrl} />
      {scenes.map((scene, i) => {
        const durationFrames = Math.round((scene.durationMs / 1000) * fps);
        const from = startFrame;
        startFrame += durationFrames;
        return (
          <React.Fragment key={i}>
            <SceneImage
              imageUrl={scene.imageUrl}
              durationFrames={durationFrames}
            />
          </React.Fragment>
        );
      })}
      <Caption cues={cues} />
    </AbsoluteFill>
  );
}
