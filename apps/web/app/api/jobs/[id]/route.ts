import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "@bfs/db/schema";
import type { Step } from "@bfs/core";

const { Pool } = pg;

function getDb() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  return drizzle(new Pool({ connectionString: url, max: 2 }), { schema });
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: jobId } = await params;
  if (!jobId) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const db = getDb();

  const jobs = await db
    .select()
    .from(schema.jobs)
    .where(eq(schema.jobs.id, jobId));
  const job = jobs[0];
  if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const steps = await db
    .select({ step: schema.jobSteps.step, status: schema.jobSteps.status })
    .from(schema.jobSteps)
    .where(eq(schema.jobSteps.jobId, jobId));

  // Get signed URL if completed
  let signedUrl: string | undefined;
  if (job.status === "completed") {
    const assets = await db
      .select()
      .from(schema.assets)
      .where(eq(schema.assets.jobId, jobId));
    const videoAsset = assets.find((a) => a.kind === "video");
    if (videoAsset) {
      const finalizeStep = steps.find((s) => s.step === "finalize");
      if (finalizeStep?.status === "done") {
        const finalizeRows = await db
          .select()
          .from(schema.jobSteps)
          .where(eq(schema.jobSteps.jobId, jobId));
        const finRow = finalizeRows.find((r) => r.step === "finalize");
        if (finRow?.outputJson) {
          const out = finRow.outputJson as { signedUrl?: string };
          signedUrl = out.signedUrl;
        }
      }
    }
  }

  return NextResponse.json({
    jobId: job.id,
    title: job.title,
    status: job.status,
    costCents: job.costCents,
    error: job.error,
    steps: steps.map((s) => ({ step: s.step as Step, status: s.status })),
    signedUrl,
  });
}
