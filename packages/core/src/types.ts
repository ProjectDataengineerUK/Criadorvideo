export type VideoFormat = "long";

export type JobStatus =
  | "queued"
  | "running"
  | "needs_attention"
  | "completed"
  | "failed";

export type StepStatus = "pending" | "running" | "done" | "failed" | "skipped";

export interface Job {
  id: string;
  channelId: string;
  title: string;
  language: string | null;
  format: VideoFormat;
  status: JobStatus;
  costCents: number;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface JobStep {
  id: string;
  jobId: string;
  step: Step;
  status: StepStatus;
  attempts: number;
  inputJson: unknown;
  outputJson: unknown;
  costCents: number;
  error: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
}

export interface Scene {
  id: string;
  jobId: string;
  index: number;
  narration: string;
  visualPrompt: string;
  character: string | null;
  durationMs: number | null;
  imageAssetId: string | null;
}

export type AssetKind =
  | "script"
  | "thumbnail_prompt"
  | "seo"
  | "audio"
  | "image"
  | "caption"
  | "video";

export interface Asset {
  id: string;
  jobId: string;
  kind: AssetKind;
  sceneIndex: number | null;
  gcsUri: string;
  metaJson: unknown;
  createdAt: Date;
}

export type MemoryKind = "verse" | "character" | "cta" | "intro_phrase";

export interface ChannelMemory {
  id: string;
  channelId: string;
  kind: MemoryKind;
  value: string;
  jobId: string;
  createdAt: Date;
}

import type { Step } from "./steps.ts";

export interface ScriptResult {
  script: string;
  wordCount: number;
  language: string;
  usedVerse: string;
  usedCharacter: string;
  usedCta: string;
  usedIntro: string;
  costCents: number;
}

export interface SeoResult {
  seoDescription: string;
  tags: string[];
  thumbnailPrompt: string;
  costCents: number;
}

export interface StoryboardScene {
  index: number;
  narration: string;
  visualPrompt: string;
  character: string | null;
  estDurationMs: number;
}

export interface AuditResult {
  passed: boolean;
  wordCountOk: boolean;
  originalityOk: boolean;
  editorialOk: boolean;
  reasons: string[];
}

export interface TtsTimepoint {
  markName: string;
  timeSeconds: number;
}

export interface TtsResult {
  audioGcsUri: string;
  durationMs: number;
  timepoints: TtsTimepoint[];
  costCents: number;
}

export interface Cue {
  index: number;
  startMs: number;
  endMs: number;
  text: string;
}
