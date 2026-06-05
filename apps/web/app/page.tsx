"use client";

import { useState } from "react";
import type { JobStatus, Step } from "@bfs/core";
import { STEPS } from "@bfs/core";

interface JobProgress {
  jobId: string;
  title: string;
  status: JobStatus;
  costCents: number;
  error: string | null;
  steps: Array<{ step: Step; status: string }>;
  signedUrl?: string;
}

const STEP_LABELS: Record<Step, string> = {
  analyze: "Analisar Título",
  strategize: "Estratégia YouTube",
  script: "Roteiro (Claude)",
  audit: "Auditoria",
  seo: "SEO & Thumbnail",
  storyboard: "Storyboard",
  images: "Imagens (Imagen)",
  tts: "Narração (TTS)",
  captions: "Legendas",
  render: "Renderizar MP4",
  finalize: "Finalizar",
};

export default function Home() {
  const [title, setTitle] = useState("");
  const [channelId, setChannelId] = useState("default");
  const [loading, setLoading] = useState(false);
  const [job, setJob] = useState<JobProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setLoading(true);
    setError(null);
    setJob(null);

    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), channelId }),
      });
      if (!res.ok) {
        const { error: msg } = (await res.json()) as { error: string };
        throw new Error(msg ?? "Falha ao criar job");
      }
      const { jobId } = (await res.json()) as { jobId: string };
      poll(jobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro desconhecido");
      setLoading(false);
    }
  }

  function poll(jobId: string) {
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/jobs/${jobId}`);
        if (!res.ok) return;
        const data = (await res.json()) as JobProgress;
        setJob(data);
        if (data.status === "completed" || data.status === "failed" || data.status === "needs_attention") {
          clearInterval(interval);
          setLoading(false);
        }
      } catch {}
    }, 3000);
  }

  function usd(cents: number) {
    return `$${(cents / 100).toFixed(2)}`;
  }

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "40px 20px" }}>
      <h1 style={{ fontSize: 28, fontWeight: 800, marginBottom: 8 }}>
        BibleFinance Studio AI
      </h1>
      <p style={{ color: "#94a3b8", marginBottom: 32 }}>
        Informe o título e receba o vídeo completo pronto para o YouTube.
      </p>

      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex: Como a Bíblia me ensinou a sair das dívidas"
          style={{
            padding: "14px 16px",
            borderRadius: 8,
            border: "1px solid #334155",
            background: "#1e293b",
            color: "#f1f5f9",
            fontSize: 16,
          }}
          required
          disabled={loading}
        />
        <input
          value={channelId}
          onChange={(e) => setChannelId(e.target.value)}
          placeholder="Channel ID (opcional)"
          style={{
            padding: "10px 16px",
            borderRadius: 8,
            border: "1px solid #334155",
            background: "#1e293b",
            color: "#94a3b8",
            fontSize: 14,
          }}
          disabled={loading}
        />
        <button
          type="submit"
          disabled={loading || !title.trim()}
          style={{
            padding: "14px 20px",
            borderRadius: 8,
            background: loading ? "#334155" : "#6366f1",
            color: "#fff",
            fontWeight: 700,
            fontSize: 16,
            border: "none",
            cursor: loading ? "default" : "pointer",
          }}
        >
          {loading ? "Gerando..." : "Gerar Vídeo"}
        </button>
      </form>

      {error && (
        <div style={{ marginTop: 20, padding: 16, background: "#450a0a", borderRadius: 8, color: "#fca5a5" }}>
          {error}
        </div>
      )}

      {job && (
        <div style={{ marginTop: 32 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>{job.title}</h2>
            <span style={{ color: "#94a3b8", fontSize: 14 }}>Custo: {usd(job.costCents)}</span>
          </div>

          <StatusBadge status={job.status} />

          <div style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 6 }}>
            {STEPS.map((step) => {
              const s = job.steps.find((x) => x.step === step);
              return (
                <StepRow key={step} step={step} status={s?.status ?? "pending"} />
              );
            })}
          </div>

          {job.status === "completed" && job.signedUrl && (
            <a
              href={job.signedUrl}
              download
              style={{
                display: "block",
                marginTop: 24,
                padding: "14px 20px",
                background: "#16a34a",
                color: "#fff",
                borderRadius: 8,
                fontWeight: 700,
                textAlign: "center",
                textDecoration: "none",
              }}
            >
              Baixar MP4
            </a>
          )}

          {job.status === "failed" && job.error && (
            <div style={{ marginTop: 16, padding: 16, background: "#450a0a", borderRadius: 8, color: "#fca5a5", fontSize: 14 }}>
              {job.error}
            </div>
          )}
        </div>
      )}
    </main>
  );
}

function StatusBadge({ status }: { status: JobStatus }) {
  const map: Record<JobStatus, { label: string; color: string }> = {
    queued: { label: "Na fila", color: "#334155" },
    running: { label: "Processando", color: "#1d4ed8" },
    needs_attention: { label: "Atenção necessária", color: "#92400e" },
    completed: { label: "Concluído", color: "#166534" },
    failed: { label: "Falhou", color: "#7f1d1d" },
  };
  const { label, color } = map[status];
  return (
    <span style={{ background: color, color: "#fff", padding: "4px 12px", borderRadius: 20, fontSize: 13, fontWeight: 600 }}>
      {label}
    </span>
  );
}

function StepRow({ step, status }: { step: Step; status: string }) {
  const icons: Record<string, string> = {
    pending: "○",
    running: "◌",
    done: "●",
    failed: "✕",
    skipped: "—",
  };
  const colors: Record<string, string> = {
    pending: "#475569",
    running: "#60a5fa",
    done: "#4ade80",
    failed: "#f87171",
    skipped: "#475569",
  };
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14 }}>
      <span style={{ color: colors[status] ?? "#475569", fontSize: 18, lineHeight: 1 }}>
        {icons[status] ?? "○"}
      </span>
      <span style={{ color: status === "done" ? "#cbd5e1" : "#64748b" }}>
        {STEP_LABELS[step]}
      </span>
    </div>
  );
}
