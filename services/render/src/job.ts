import path from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";
import fs from "node:fs";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import * as repo from "@bfs/db/repo";
import { getGcsStore, gcsKey } from "@bfs/storage";
import { buildCues } from "@bfs/media/captions";
import type { TtsResult } from "@bfs/core";

const FPS = 30;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function run() {
  const jobId = process.env.JOB_ID;
  if (!jobId) throw new Error("JOB_ID env var is required");

  console.log({ jobId, msg: "Render job started" });

  const store = getGcsStore();
  const scenes = await repo.getScenes(jobId);
  if (scenes.length === 0) throw new Error(`No scenes found for job ${jobId}`);

  const audioAsset = await repo.getAsset(jobId, "audio");
  if (!audioAsset) throw new Error("No audio asset found");

  const captionAsset = await repo.getAsset(jobId, "caption");
  if (!captionAsset) throw new Error("No caption asset found");

  const ttsResult = await repo.getStepOutput<TtsResult>(jobId, "tts");

  // Download audio
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "bfs-render-"));
  const audioLocalPath = path.join(tmpDir, "narration.wav");
  const audioBytes = await store.get(audioAsset.gcsUri.replace(/^gs:\/\/[^/]+\//, ""));
  await fs.promises.writeFile(audioLocalPath, audioBytes);

  // Download images
  const imageAssets = await Promise.all(
    scenes.map(async (scene) => {
      const asset = await repo.getAsset(jobId, "image");
      if (!asset) throw new Error(`No image asset for scene ${scene.index}`);
      const key = asset.gcsUri.replace(/^gs:\/\/[^/]+\//, "");
      const bytes = await store.get(key);
      const localPath = path.join(tmpDir, `scene_${String(scene.index).padStart(3, "0")}.png`);
      await fs.promises.writeFile(localPath, bytes);
      return { sceneIndex: scene.index, localPath };
    }),
  );

  // Build cues from SRT timepoints
  const segments = scenes.map((s, i) => ({ markName: `s${i}`, text: s.narration }));
  const cues = buildCues(segments, ttsResult.timepoints, ttsResult.durationMs);

  // Prepare Remotion props
  const sceneProps = scenes.map((scene, i) => ({
    imageUrl: imageAssets[i]?.localPath ?? "",
    durationMs: scene.durationMs ?? 12_000,
  }));
  const durationFrames = Math.round((ttsResult.durationMs / 1000) * FPS) + FPS;

  // Bundle Remotion
  const entryPoint = path.resolve(__dirname, "root.tsx");
  const bundleLocation = await bundle({ entryPoint });

  const composition = await selectComposition({
    serveUrl: bundleLocation,
    id: "BibleFinanceVideo",
    inputProps: {
      scenes: sceneProps,
      audioUrl: audioLocalPath,
      cues,
      fps: FPS,
      durationFrames,
    },
  });

  const outputPath = path.join(tmpDir, "output.mp4");
  await renderMedia({
    composition,
    serveUrl: bundleLocation,
    codec: "h264",
    outputLocation: outputPath,
    inputProps: {
      scenes: sceneProps,
      audioUrl: audioLocalPath,
      cues,
      fps: FPS,
    },
  });

  // Upload MP4
  const mp4Key = gcsKey(jobId, "video.mp4");
  const mp4Bytes = await fs.promises.readFile(outputPath);
  await store.put(mp4Key, mp4Bytes, "video/mp4");

  // Persist video asset
  await repo.saveAsset({ jobId, kind: "video", sceneIndex: null, gcsUri: store.uri(mp4Key) });

  // Mark render step done
  await repo.markStepDone(jobId, "render", { videoGcsUri: store.uri(mp4Key) }, 0);

  // Publish finalize step via worker
  await publishFinalize(jobId);

  // Cleanup
  await fs.promises.rm(tmpDir, { recursive: true, force: true });
  console.log({ jobId, msg: "Render job completed" });
}

async function publishFinalize(jobId: string): Promise<void> {
  const topicName = process.env.PUBSUB_TOPIC ?? "pipeline";
  const projectId = process.env.GCP_PROJECT ?? "";
  const url = `https://pubsub.googleapis.com/v1/projects/${projectId}/topics/${topicName}:publish`;

  const data = Buffer.from(JSON.stringify({ jobId, step: "finalize" })).toString("base64");

  const tokenRes = await fetch(
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
    { headers: { "Metadata-Flavor": "Google" } },
  );
  const { access_token } = (await tokenRes.json()) as { access_token: string };

  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ data }] }),
  });
  if (!res.ok) throw new Error(`Pub/Sub publish failed: ${res.status}`);
}

run().catch((err) => {
  console.error({ msg: "Render job failed", err });
  process.exit(1);
});
