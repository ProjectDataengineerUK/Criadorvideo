-- BibleFinance Studio AI — schema inicial
-- Executar uma vez contra o banco Cloud SQL PostgreSQL

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS jobs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id  TEXT NOT NULL DEFAULT 'default',
  title       TEXT NOT NULL,
  language    TEXT,
  format      TEXT NOT NULL DEFAULT 'long',
  status      TEXT NOT NULL DEFAULT 'queued',
  cost_cents  INTEGER NOT NULL DEFAULT 0,
  error       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS job_steps (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id       UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  step         TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending',
  attempts     INTEGER NOT NULL DEFAULT 0,
  input_json   JSONB,
  output_json  JSONB,
  cost_cents   INTEGER NOT NULL DEFAULT 0,
  error        TEXT,
  started_at   TIMESTAMPTZ,
  finished_at  TIMESTAMPTZ,
  CONSTRAINT job_steps_job_step_uq UNIQUE (job_id, step)
);

CREATE TABLE IF NOT EXISTS scenes (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id          UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  index           INTEGER NOT NULL,
  narration       TEXT NOT NULL,
  visual_prompt   TEXT NOT NULL,
  character       TEXT,
  duration_ms     INTEGER,
  image_asset_id  UUID,
  CONSTRAINT scenes_job_index_uq UNIQUE (job_id, index)
);

CREATE TABLE IF NOT EXISTS assets (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id       UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL,
  scene_index  INTEGER,
  gcs_uri      TEXT NOT NULL,
  meta_json    JSONB,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS assets_job_idx ON assets(job_id);

CREATE TABLE IF NOT EXISTS channel_memory (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id  TEXT NOT NULL DEFAULT 'default',
  kind        TEXT NOT NULL,
  value       TEXT NOT NULL,
  job_id      UUID NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS channel_memory_lookup_idx ON channel_memory(channel_id, kind);

-- IAM users (Cloud SQL IAM auth) — ajustar service account emails conforme projeto
-- GRANT ALL ON ALL TABLES IN SCHEMA public TO "bfs-worker@PROJECT.iam";
-- GRANT ALL ON ALL TABLES IN SCHEMA public TO "bfs-render@PROJECT.iam";
-- GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA public TO "bfs-web@PROJECT.iam";
