import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema.js";

export type Db = LibSQLDatabase<typeof schema>;

let client: Client | null = null;
let db: Db | null = null;
let schemaReady: Promise<void> | null = null;

function makeClient(): Client {
  const url = process.env.TURSO_DATABASE_URL;
  if (url) {
    return createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  }
  // Local development fallback: a SQLite file on disk. On Vercel the
  // filesystem is ephemeral, so refuse to fall back there — a missing
  // Turso configuration must fail loudly instead of losing data.
  if (process.env.VERCEL) {
    throw new Error("TURSO_DATABASE_URL is not set");
  }
  const path = process.env.LOCAL_DATABASE_PATH ?? "local.db";
  return createClient({ url: `file:${path}` });
}

export function getDb(): Db {
  if (!db) {
    client = makeClient();
    db = drizzle(client, { schema });
  }
  return db;
}

/**
 * Idempotent schema creation, run once per serverless instance before the
 * first query. The canonical migrations live in drizzle/; this mirrors the
 * final schema so a fresh Turso database (or a fresh local file) works
 * without a separate migration step. If data/app.sql was loaded into the
 * database, these statements are no-ops.
 */
export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    getDb();
    schemaReady = (async () => {
      await client!.executeMultiple(`
        CREATE TABLE IF NOT EXISTS plants (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          location TEXT,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS waterings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          plant_id INTEGER NOT NULL,
          watered_at INTEGER NOT NULL,
          note TEXT,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
      `);
      await seedOnce();
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  return schemaReady;
}

/**
 * One-time seed of the original six plants, guarded by a meta flag so it
 * runs exactly once per database: a fresh/empty Turso database gets the
 * plants back, but intentionally deleting every plant later stays deleted.
 * Timestamps match data/app.sql (the original Muse app records).
 */
async function seedOnce(): Promise<void> {
  const flag = await client!.execute(
    "SELECT value FROM meta WHERE key = 'seeded_v1'",
  );
  if (flag.rows.length > 0) return;
  const existing = await client!.execute("SELECT COUNT(*) AS n FROM plants");
  if (Number(existing.rows[0]?.n ?? 0) === 0) {
    const plants: Array<[string, number, number]> = [
      // name, plant created_at, watered_at
      ["Magnus", 1797736088476, 1797734792200],
      ["Beavis", 1797736088579, 1797734925713],
      ["Butthead", 1797736088618, 1797734962490],
      ["Mango", 1797736088688, 1797734981193],
      ["Mango jr", 1797736088772, 1797734977742],
      ["Air plant", 1797736088806, 1797735016599],
    ];
    for (const [name, createdAt, wateredAt] of plants) {
      const inserted = await client!.execute({
        sql: "INSERT INTO plants (name, location, created_at) VALUES (?, NULL, ?)",
        args: [name, createdAt],
      });
      await client!.execute({
        sql: "INSERT INTO waterings (plant_id, watered_at, note, created_at) VALUES (?, ?, NULL, ?)",
        args: [Number(inserted.lastInsertRowid), wateredAt, createdAt],
      });
    }
  }
  await client!.execute(
    "INSERT OR IGNORE INTO meta (key, value) VALUES ('seeded_v1', '1')",
  );
}
