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

export function getClient(): Client {
  getDb();
  return client!;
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
 *
 * A fresh database starts empty on purpose: the app never seeds itself.
 * Restoring data is an explicit act — load data/app.sql or a backup dump
 * (see README) — so an empty plant list always means the database really
 * is empty, never a seeding state to second-guess.
 */
export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    getDb();
    schemaReady = (async () => {
      // The DROP removes the meta table left over from the old
      // seed-if-empty guard; it is a no-op once the table is gone.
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
        CREATE TABLE IF NOT EXISTS login_attempts (
          ip TEXT PRIMARY KEY,
          failures INTEGER NOT NULL,
          last_failure_at INTEGER NOT NULL
        );
        DROP TABLE IF EXISTS meta;
      `);
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  return schemaReady;
}
