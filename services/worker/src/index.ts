import { resolveTransitions, type Step } from "@bfs/core";
import { HANDLERS } from "./handlers.ts";

interface PipelineMessage {
  jobId: string;
  step: Step;
}

// Esqueleto do push handler do Pub/Sub.
// Produção: validar OIDC do push, ler/gravar job_steps no Postgres (idempotência),
// publicar próximas etapas e contabilizar custo (teto ~US$2 → needs_attention).
export async function handlePipelineMessage(
  msg: PipelineMessage,
  deps: {
    isDone(jobId: string, step: Step): Promise<boolean>;
    markRunning(jobId: string, step: Step): Promise<void>;
    markDone(jobId: string, step: Step, out: unknown, costCents: number): Promise<void>;
    bumpAttempt(jobId: string, step: Step, err: unknown): Promise<void>;
    doneLookup(jobId: string): Promise<{ isDone(step: Step): boolean }>;
    publish(jobId: string, step: Step): Promise<void>;
  },
): Promise<void> {
  if (await deps.isDone(msg.jobId, msg.step)) return; // idempotência (AT-003)

  await deps.markRunning(msg.jobId, msg.step);
  let out;
  try {
    out = await HANDLERS[msg.step](msg.jobId);
  } catch (err) {
    await deps.bumpAttempt(msg.jobId, msg.step, err);
    throw err; // nack → redelivery do Pub/Sub (retry)
  }

  await deps.markDone(msg.jobId, msg.step, out.data, out.costCents);

  const lookup = await deps.doneLookup(msg.jobId);
  const ctx = out.auditPassed !== undefined ? { auditPassed: out.auditPassed } : {};
  const next = resolveTransitions(msg.step, ctx, lookup);
  for (const n of next) {
    await deps.publish(msg.jobId, n);
  }
}
