export const STEPS = [
  "analyze",
  "strategize",
  "script",
  "audit",
  "seo",
  "storyboard",
  "images",
  "tts",
  "captions",
  "render",
  "finalize",
] as const;

export type Step = (typeof STEPS)[number];

export const FIRST_STEP: Step = "analyze";

export interface AdvanceContext {
  auditPassed?: boolean;
}

export interface DoneStepLookup {
  isDone(step: Step): boolean;
}

const RENDER_DEPS: Step[] = ["images", "tts", "captions"];

export function nextSteps(step: Step, ctx: AdvanceContext = {}): Step[] {
  switch (step) {
    case "analyze":
      return ["strategize"];
    case "strategize":
      return ["script"];
    case "script":
      return ["audit"];
    case "audit":
      return ctx.auditPassed ? ["seo"] : ["script"];
    case "seo":
      return ["storyboard"];
    case "storyboard":
      return ["images", "tts"];
    case "tts":
      return ["captions"];
    case "images":
      return [];
    case "captions":
      return [];
    case "render":
      return ["finalize"];
    case "finalize":
      return [];
    default:
      return [];
  }
}

export function canRender(done: DoneStepLookup): boolean {
  return RENDER_DEPS.every((s) => done.isDone(s));
}

export function resolveTransitions(
  step: Step,
  ctx: AdvanceContext,
  done: DoneStepLookup,
): Step[] {
  const next = nextSteps(step, ctx);
  const isJoinStep = step === "images" || step === "tts" || step === "captions";
  if (isJoinStep) {
    return canRender(done) ? ["render"] : next;
  }
  return next;
}
