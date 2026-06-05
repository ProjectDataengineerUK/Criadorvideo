import {
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const jobs = pgTable("jobs", {
  id: uuid("id").defaultRandom().primaryKey(),
  channelId: text("channel_id").notNull().default("default"),
  title: text("title").notNull(),
  language: text("language"),
  format: text("format").notNull().default("long"),
  status: text("status").notNull().default("queued"),
  costCents: integer("cost_cents").notNull().default(0),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const jobSteps = pgTable(
  "job_steps",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    step: text("step").notNull(),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    inputJson: jsonb("input_json"),
    outputJson: jsonb("output_json"),
    costCents: integer("cost_cents").notNull().default(0),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("job_steps_job_step_uq").on(t.jobId, t.step)],
);

export const scenes = pgTable(
  "scenes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    index: integer("index").notNull(),
    narration: text("narration").notNull(),
    visualPrompt: text("visual_prompt").notNull(),
    character: text("character"),
    durationMs: integer("duration_ms"),
    imageAssetId: uuid("image_asset_id"),
  },
  (t) => [uniqueIndex("scenes_job_index_uq").on(t.jobId, t.index)],
);

export const assets = pgTable(
  "assets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    sceneIndex: integer("scene_index"),
    gcsUri: text("gcs_uri").notNull(),
    metaJson: jsonb("meta_json"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("assets_job_idx").on(t.jobId)],
);

export const channelMemory = pgTable(
  "channel_memory",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    channelId: text("channel_id").notNull().default("default"),
    kind: text("kind").notNull(),
    value: text("value").notNull(),
    jobId: uuid("job_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("channel_memory_lookup_idx").on(t.channelId, t.kind)],
);

export type JobRow = typeof jobs.$inferSelect;
export type NewJobRow = typeof jobs.$inferInsert;
export type JobStepRow = typeof jobSteps.$inferSelect;
export type SceneRow = typeof scenes.$inferSelect;
export type AssetRow = typeof assets.$inferSelect;
export type ChannelMemoryRow = typeof channelMemory.$inferSelect;
