import React from "react";
import { Composition } from "remotion";
import { BibleFinanceVideo, type VideoProps } from "./composition.tsx";

const FPS = 30;
const WIDTH = 1920;
const HEIGHT = 1080;

export function RemotionRoot({ durationFrames = 300, videoProps }: {
  durationFrames?: number;
  videoProps?: VideoProps;
}) {
  const defaultProps: VideoProps = videoProps ?? {
    scenes: [{ imageUrl: "", durationMs: 10_000 }],
    audioUrl: "",
    cues: [],
    fps: FPS,
  };
  return (
    <Composition
      id="BibleFinanceVideo"
      component={BibleFinanceVideo}
      durationInFrames={durationFrames}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
      defaultProps={defaultProps}
    />
  );
}
