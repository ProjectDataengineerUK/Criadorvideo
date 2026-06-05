import { Hono } from "hono";
import { resolveTransitions, type Step, STEPS } from "@bfs/core";
import * as repo from "@bfs/db/repo";
import { handlePipelineMessage } from "./index.ts";

const app = new Hono();

app.get("/healthz", (c) => c.text("ok"));

app.post("/pipeline", async (c) => {
  let body: { message?: { data?: string; messageId?: string } };
  try {
    body = await c.req.json();
  } catch {
    return c.text("Bad Request", 400);
  }

  const raw = body?.message?.data;
  if (!raw) return c.text("No data", 400);

  let payload: { jobId: string; step: string };
  try {
    payload = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
  } catch {
    return c.text("Invalid payload", 400);
  }

  const { jobId, step } = payload;
  if (!jobId || !STEPS.includes(step as Step)) {
    return c.text("Invalid jobId or step", 400);
  }

  try {
    await handlePipelineMessage(
      { jobId, step: step as Step },
      {
        async isDone(jId, s) {
          const r = await repo.getStepRow(jId, s);
          return r?.status === "done";
        },
        async markRunning(jId, s) {
          await repo.markStepRunning(jId, s);
        },
        async markDone(jId, s, out, costCents) {
          await repo.markStepDone(jId, s, out, costCents);
        },
        async bumpAttempt(jId, s, err) {
          await repo.bumpAttempt(jId, s, err);
        },
        async doneLookup(jId) {
          return repo.getDoneLookup(jId);
        },
        async publish(jId, s) {
          await publishStep(jId, s);
        },
      },
    );
    return c.text("ok");
  } catch (err) {
    console.error({ jobId, step, err });
    return c.text("Internal Server Error", 500);
  }
});

// Create a new job and publish the first step
app.post("/jobs", async (c) => {
  let body: { title?: string; channelId?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.text("Bad Request", 400);
  }
  const { title, channelId = "default" } = body;
  if (!title) return c.json({ error: "title is required" }, 400);

  const jobId = await repo.createJobWithSteps(title, channelId, [...STEPS]);
  await publishStep(jobId, "analyze");
  return c.json({ jobId }, 201);
});

async function publishStep(jobId: string, step: Step): Promise<void> {
  const topicName = process.env.PUBSUB_TOPIC ?? "pipeline";
  const projectId = process.env.GCP_PROJECT ?? "";
  const url = `https://pubsub.googleapis.com/v1/projects/${projectId}/topics/${topicName}:publish`;

  const data = Buffer.from(JSON.stringify({ jobId, step })).toString("base64");
  const token = await getAccessToken();

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messages: [{ data }] }),
  });
  if (!res.ok) {
    throw new Error(`Pub/Sub publish failed: ${res.status} ${await res.text()}`);
  }
}

async function getAccessToken(): Promise<string> {
  const url =
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";
  const res = await fetch(url, { headers: { "Metadata-Flavor": "Google" } });
  if (!res.ok) throw new Error("Failed to fetch access token");
  const json = (await res.json()) as { access_token: string };
  return json.access_token;
}

const port = Number(process.env.PORT ?? 8080);
export default {
  port,
  fetch: app.fetch,
};
