import { eq, and } from "drizzle-orm";
import { getDb, schema } from "./client.ts";
import type {
  JobRow,
  JobStepRow,
  SceneRow,
  AssetRow,
  ChannelMemoryRow,
} from "./schema.ts";
import type { JobStatus, MemoryKind, AssetKind } from "@bfs/core";

export type { JobRow, JobStepRow, SceneRow, AssetRow, ChannelMemoryRow };

export async function getJob(jobId: string): Promise<JobRow> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.jobs)
    .where(eq(schema.jobs.id, jobId));
  const row = rows[0];
  if (!row) throw new Error(`Job not found: ${jobId}`);
  return row;
}

export async function updateJobLanguage(
  jobId: string,
  language: string,
): Promise<void> {
  const db = getDb();
  await db
    .update(schema.jobs)
    .set({ language, updatedAt: new Date() })
    .where(eq(schema.jobs.id, jobId));
}

export async function updateJobStatus(
  jobId: string,
  status: JobStatus,
  error?: string,
): Promise<void> {
  const db = getDb();
  await db
    .update(schema.jobs)
    .set({ status, error: error ?? null, updatedAt: new Date() })
    .where(eq(schema.jobs.id, jobId));
}

export async function accumulateCost(
  jobId: string,
  costCents: number,
): Promise<void> {
  if (costCents <= 0) return;
  const db = getDb();
  const rows = await db
    .select({ costCents: schema.jobs.costCents })
    .from(schema.jobs)
    .where(eq(schema.jobs.id, jobId));
  const current = rows[0]?.costCents ?? 0;
  await db
    .update(schema.jobs)
    .set({ costCents: current + costCents, updatedAt: new Date() })
    .where(eq(schema.jobs.id, jobId));
}

export async function getStepOutput<T>(
  jobId: string,
  step: string,
): Promise<T> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.jobSteps)
    .where(
      and(
        eq(schema.jobSteps.jobId, jobId),
        eq(schema.jobSteps.step, step),
      ),
    );
  const row = rows[0];
  if (!row) throw new Error(`Step not found: ${step} for job ${jobId}`);
  return row.outputJson as T;
}

export async function getStepRow(
  jobId: string,
  step: string,
): Promise<JobStepRow | undefined> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.jobSteps)
    .where(
      and(
        eq(schema.jobSteps.jobId, jobId),
        eq(schema.jobSteps.step, step),
      ),
    );
  return rows[0];
}

export async function markStepRunning(
  jobId: string,
  step: string,
): Promise<void> {
  const db = getDb();
  await db
    .update(schema.jobSteps)
    .set({ status: "running", startedAt: new Date(), attempts: 1 })
    .where(
      and(
        eq(schema.jobSteps.jobId, jobId),
        eq(schema.jobSteps.step, step),
      ),
    );
}

export async function markStepDone(
  jobId: string,
  step: string,
  outputJson: unknown,
  costCents: number,
): Promise<void> {
  const db = getDb();
  await db
    .update(schema.jobSteps)
    .set({
      status: "done",
      outputJson,
      costCents,
      finishedAt: new Date(),
    })
    .where(
      and(
        eq(schema.jobSteps.jobId, jobId),
        eq(schema.jobSteps.step, step),
      ),
    );
}

export async function bumpAttempt(
  jobId: string,
  step: string,
  err: unknown,
): Promise<void> {
  const db = getDb();
  const row = await getStepRow(jobId, step);
  const attempts = (row?.attempts ?? 0) + 1;
  const errMsg = err instanceof Error ? err.message : String(err);
  const status = attempts >= 3 ? "failed" : "pending";
  await db
    .update(schema.jobSteps)
    .set({ status, attempts, error: errMsg })
    .where(
      and(
        eq(schema.jobSteps.jobId, jobId),
        eq(schema.jobSteps.step, step),
      ),
    );
}

export async function getChannelMemory(
  channelId: string,
): Promise<ChannelMemoryRow[]> {
  const db = getDb();
  return db
    .select()
    .from(schema.channelMemory)
    .where(eq(schema.channelMemory.channelId, channelId));
}

export async function saveChannelMemory(entry: {
  channelId: string;
  kind: MemoryKind;
  value: string;
  jobId: string;
}): Promise<void> {
  const db = getDb();
  await db.insert(schema.channelMemory).values(entry);
}

export async function saveScenes(
  scenes: {
    jobId: string;
    index: number;
    narration: string;
    visualPrompt: string;
    character: string | null;
    durationMs: number | null;
  }[],
): Promise<void> {
  if (scenes.length === 0) return;
  const db = getDb();
  await db.insert(schema.scenes).values(scenes);
}

export async function getScenes(jobId: string): Promise<SceneRow[]> {
  const db = getDb();
  return db
    .select()
    .from(schema.scenes)
    .where(eq(schema.scenes.jobId, jobId));
}

export async function saveAsset(asset: {
  jobId: string;
  kind: AssetKind;
  sceneIndex: number | null;
  gcsUri: string;
  metaJson?: unknown;
}): Promise<string> {
  const db = getDb();
  const rows = await db
    .insert(schema.assets)
    .values(asset)
    .returning({ id: schema.assets.id });
  return rows[0]!.id;
}

export async function getAsset(
  jobId: string,
  kind: AssetKind,
): Promise<AssetRow | undefined> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.assets)
    .where(
      and(
        eq(schema.assets.jobId, jobId),
        eq(schema.assets.kind, kind),
      ),
    );
  return rows[0];
}

export async function createJobWithSteps(
  title: string,
  channelId: string,
  steps: string[],
): Promise<string> {
  const db = getDb();
  const jobRows = await db
    .insert(schema.jobs)
    .values({ title, channelId })
    .returning({ id: schema.jobs.id });
  const jobId = jobRows[0]!.id;
  await db.insert(schema.jobSteps).values(
    steps.map((step) => ({ jobId, step })),
  );
  return jobId;
}

export async function getDoneLookup(
  jobId: string,
): Promise<{ isDone(step: string): boolean }> {
  const db = getDb();
  const rows = await db
    .select({ step: schema.jobSteps.step, status: schema.jobSteps.status })
    .from(schema.jobSteps)
    .where(eq(schema.jobSteps.jobId, jobId));
  const done = new Set(rows.filter((r) => r.status === "done").map((r) => r.step));
  return { isDone: (s: string) => done.has(s) };
}
