import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.ts";

const { Pool } = pg;

function createPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  return new Pool({ connectionString: url, max: 10 });
}

let _db: ReturnType<typeof drizzle> | undefined;

export function getDb() {
  if (!_db) _db = drizzle(createPool(), { schema });
  return _db;
}

export { schema };
