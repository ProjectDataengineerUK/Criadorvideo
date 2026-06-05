import type { Step } from "@bfs/core";
import { COST_CEILING_CENTS } from "@bfs/core";
import {
  analyze,
  strategize,
  writeScript,
  audit,
  generateSeo,
  buildStoryboard,
} from "@bfs/agents";
import { generateTts } from "@bfs/media/tts";
import { generateAllSceneImages } from "@bfs/media/imagen";
import { buildSrt } from "@bfs/media/captions";
import { getGcsStore, gcsKey } from "@bfs/storage";
import * as repo from "@bfs/db/repo";
import { v4 as uuidv4 } from "uuid";

export interface StepOutput {
  costCents: number;
  data: unknown;
  auditPassed?: boolean;
}

export type StepHandler = (jobId: string) => Promise<StepOutput>;

async function guardCost(jobId: string, additionalCents: number): Promise<void> {
  const job = await repo.getJob(jobId);
  if (job.costCents + additionalCents > COST_CEILING_CENTS) {
    await repo.updateJobStatus(jobId, "needs_attention",
      `Cost ceiling reached: ${job.costCents + additionalCents} cents`);
    throw new Error(`Cost ceiling of ${COST_CEILING_CENTS}¢ exceeded`);
  }
}

export const HANDLERS: Record<Step, StepHandler> = {
  analyze: async (jobId) => {
    const job = await repo.getJob(jobId);
    const r = await analyze(job.title);
    await repo.updateJobLanguage(jobId, r.language);
    await repo.accumulateCost(jobId, r.costCents);
    return { costCents: r.costCents, data: r };
  },

  strategize: async (jobId) => {
    const job = await repo.getJob(jobId);
    const analyzeResult = await repo.getStepOutput<Awaited<ReturnType<typeof analyze>>>(jobId, "analyze");
    const r = await strategize(analyzeResult, job.title);
    await repo.accumulateCost(jobId, r.costCents);
    return { costCents: r.costCents, data: r };
  },

  script: async (jobId) => {
    const job = await repo.getJob(jobId);
    const language = job.language ?? "pt";
    const channelId = job.channelId;
    const memory = await repo.getChannelMemory(channelId);
    const byKind = (k: string) => memory.filter((m) => m.kind === k).map((m) => m.value);

    await guardCost(jobId, 50);
    const r = await writeScript({
      title: job.title,
      language,
      channelId,
      usedVerses: byKind("verse"),
      usedCharacters: byKind("character"),
      usedCtas: byKind("cta"),
      usedIntros: byKind("intro_phrase"),
    });
    await repo.accumulateCost(jobId, r.costCents);
    return { costCents: r.costCents, data: r };
  },

  audit: async (jobId) => {
    const scriptResult = await repo.getStepOutput<Awaited<ReturnType<typeof writeScript>>>(jobId, "script");
    const r = await audit(scriptResult);
    return { costCents: 0, data: r, auditPassed: r.passed };
  },

  seo: async (jobId) => {
    const job = await repo.getJob(jobId);
    const scriptResult = await repo.getStepOutput<Awaited<ReturnType<typeof writeScript>>>(jobId, "script");
    const r = await generateSeo({
      title: job.title,
      language: job.language ?? "pt",
      script: scriptResult.script,
    });
    await repo.accumulateCost(jobId, r.costCents);
    // persist channel memory after audit passes
    const channelId = job.channelId;
    const auditResult = await repo.getStepOutput<Awaited<ReturnType<typeof audit>>>(jobId, "audit");
    if (auditResult.passed) {
      const scriptOut = await repo.getStepOutput<Awaited<ReturnType<typeof writeScript>>>(jobId, "script");
      await Promise.all([
        repo.saveChannelMemory({ channelId, kind: "verse", value: scriptOut.usedVerse, jobId }),
        repo.saveChannelMemory({ channelId, kind: "character", value: scriptOut.usedCharacter, jobId }),
        repo.saveChannelMemory({ channelId, kind: "cta", value: scriptOut.usedCta, jobId }),
        repo.saveChannelMemory({ channelId, kind: "intro_phrase", value: scriptOut.usedIntro, jobId }),
      ]);
    }
    const store = getGcsStore();
    const key = gcsKey(jobId, "seo.json");
    await store.put(key, Buffer.from(JSON.stringify(r)), "application/json");
    await repo.saveAsset({ jobId, kind: "seo", sceneIndex: null, gcsUri: store.uri(key) });
    return { costCents: r.costCents, data: r };
  },

  storyboard: async (jobId) => {
    const job = await repo.getJob(jobId);
    const scriptResult = await repo.getStepOutput<Awaited<ReturnType<typeof writeScript>>>(jobId, "script");
    const scenes = await buildStoryboard({
      script: scriptResult.script,
      language: job.language ?? "pt",
    });
    await repo.saveScenes(
      scenes.map((s) => ({
        jobId,
        index: s.index,
        narration: s.narration,
        visualPrompt: s.visualPrompt,
        character: s.character,
        durationMs: s.estDurationMs,
      })),
    );
    return { costCents: 0, data: scenes };
  },

  images: async (jobId) => {
    const scenes = await repo.getScenes(jobId);
    const store = getGcsStore();
    const jobSeed = Math.abs(Buffer.from(jobId.replace(/-/g, ""), "hex").readUInt32BE(0));
    const results = await generateAllSceneImages(scenes, jobId, jobSeed, store);
    for (const r of results) {
      await repo.saveAsset({
        jobId,
        kind: "image",
        sceneIndex: r.sceneIndex,
        gcsUri: r.gcsUri,
      });
    }
    const totalCost = results.reduce((s, r) => s + r.costCents, 0);
    await repo.accumulateCost(jobId, totalCost);
    return { costCents: totalCost, data: results };
  },

  tts: async (jobId) => {
    const job = await repo.getJob(jobId);
    const scriptResult = await repo.getStepOutput<Awaited<ReturnType<typeof writeScript>>>(jobId, "script");
    const store = getGcsStore();
    const r = await generateTts(
      { script: scriptResult.script, language: job.language ?? "pt" },
      store,
      jobId,
    );
    await repo.saveAsset({ jobId, kind: "audio", sceneIndex: null, gcsUri: r.audioGcsUri });
    await repo.accumulateCost(jobId, r.costCents);
    return { costCents: r.costCents, data: r };
  },

  captions: async (jobId) => {
    const ttsResult = await repo.getStepOutput<Awaited<ReturnType<typeof generateTts>>>(jobId, "tts");
    const scenes = await repo.getScenes(jobId);
    const segments = scenes.map((s, i) => ({
      markName: `s${i}`,
      text: s.narration,
    }));
    const srt = buildSrt(segments, ttsResult.timepoints, ttsResult.durationMs);
    const store = getGcsStore();
    const key = gcsKey(jobId, "captions.srt");
    await store.put(key, Buffer.from(srt, "utf8"), "text/plain");
    await repo.saveAsset({ jobId, kind: "caption", sceneIndex: null, gcsUri: store.uri(key) });
    return { costCents: 0, data: { gcsUri: store.uri(key), srt } };
  },

  render: async (jobId) => {
    const runJobUrl = process.env.RENDER_JOB_URL;
    if (!runJobUrl) throw new Error("RENDER_JOB_URL is required");

    const token = await fetchIdentityToken(runJobUrl);
    const res = await fetch(runJobUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ jobId }),
    });
    if (!res.ok) {
      throw new Error(`Render job trigger failed: ${res.status} ${await res.text()}`);
    }
    return { costCents: 0, data: { triggered: true, jobId } };
  },

  finalize: async (jobId) => {
    const videoAsset = await repo.getAsset(jobId, "video");
    if (!videoAsset) throw new Error(`No video asset for job ${jobId}`);
    const store = getGcsStore();
    const videoKey = videoAsset.gcsUri.replace(/^gs:\/\/[^/]+\//, "");
    const signedUrl = await store.signedUrl(videoKey, 7 * 24 * 3600);
    await repo.updateJobStatus(jobId, "completed");
    return { costCents: 0, data: { signedUrl } };
  },
};

async function fetchIdentityToken(audience: string): Promise<string> {
  const metaUrl =
    `http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity?audience=${encodeURIComponent(audience)}`;
  const res = await fetch(metaUrl, { headers: { "Metadata-Flavor": "Google" } });
  if (!res.ok) throw new Error("Failed to fetch identity token from metadata server");
  return res.text();
}

// Re-export uuid for use in server.ts
export { uuidv4 };
