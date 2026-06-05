import { FIRST_STEP, resolveTransitions, type Step } from "@bfs/core";

export interface SimulateOptions {
  // Quantas vezes o audit reprova antes de passar (loop de regeneração).
  auditFailures?: number;
  maxIterations?: number;
}

export interface SimulateResult {
  order: Step[];
  done: Set<Step>;
  reachedFinalize: boolean;
}

// Simula a coreografia: processa uma fila de mensagens de step, marcando-os
// done e enfileirando as próximas via resolveTransitions. Modela o loop do
// audit e o join do render. Usado em teste para garantir que o DAG sempre
// chega em `finalize` sem ciclos não-intencionais nem dead-ends.
export function simulatePipeline(opts: SimulateOptions = {}): SimulateResult {
  const auditFailures = opts.auditFailures ?? 0;
  const maxIterations = opts.maxIterations ?? 100;

  const done = new Set<Step>();
  const order: Step[] = [];
  const queue: Step[] = [FIRST_STEP];
  let remainingAuditFailures = auditFailures;
  let iterations = 0;

  const lookup = { isDone: (s: Step) => done.has(s) };

  while (queue.length > 0) {
    if (++iterations > maxIterations) break;
    const step = queue.shift() as Step;

    const auditPassed = step === "audit" ? remainingAuditFailures-- <= 0 : true;
    if (step === "audit" && !auditPassed) {
      // reprova: re-script; não marca audit como done ainda
      order.push(step);
      for (const n of resolveTransitions(step, { auditPassed }, lookup)) {
        queue.push(n);
      }
      done.delete("script");
      continue;
    }

    done.add(step);
    order.push(step);
    for (const n of resolveTransitions(step, { auditPassed }, lookup)) {
      if (!queue.includes(n)) queue.push(n);
    }
  }

  return { order, done, reachedFinalize: done.has("finalize") };
}
