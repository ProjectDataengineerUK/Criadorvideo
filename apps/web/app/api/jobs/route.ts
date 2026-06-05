import { NextResponse } from "next/server";
import { STEPS } from "@bfs/core";

const WORKER_URL = process.env.WORKER_URL ?? "http://localhost:8080";

export async function POST(req: Request) {
  let body: { title?: string; channelId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { title, channelId = "default" } = body;
  if (!title?.trim()) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }
  if (title.length > 200) {
    return NextResponse.json({ error: "title too long" }, { status: 400 });
  }

  const res = await fetch(`${WORKER_URL}/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: title.trim(), channelId }),
  });

  if (!res.ok) {
    const text = await res.text();
    return NextResponse.json({ error: text }, { status: res.status });
  }

  const data = (await res.json()) as { jobId: string };
  return NextResponse.json(data, { status: 201 });
}
