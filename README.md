# Plant Watering — Ink

A minimal plant watering tracker. One row per plant: a large number for days
since it was last watered, the name, and a droplet to tap when you water it.
The plant that has waited longest sits first. Paper white, black type,
hairline rules, almost no words. Password-gated, single user.

## What it does

- Add a plant with an optional location and last-watered date (not sure, just
  now, or a picked date)
- Record a watering with one tap, with undo
- Per-plant history, including backfilling earlier waterings with a note
- Fix or remove a mistaken entry, edit or remove a plant

## Stack

- **React 19** and **TypeScript** on the client, styled with **Tailwind CSS 4**,
  built with **Vite**
- **TanStack Query** for data fetching and cache invalidation
- **Vercel serverless functions** in `api/` — plain HTTP handlers, with
  **Zod** schemas validating every request
- **SQLite** via **Turso** (libSQL) in production, accessed through
  **Drizzle ORM**; versioned SQL migrations live in `drizzle/`, and the
  server also creates the schema idempotently on first use, so a fresh
  database works without a migration step
- **Argon2id** password hashing (see Auth below)

## Layout

```
client/src/App.tsx      the whole UI: login, list, sheets, forms
client/src/api.ts       fetch client for the /api routes
client/src/theme.css    Tailwind setup and the monochrome tokens
api/                    Vercel serverless routes (plants, waterings, login, …)
server/src/service.ts   plant/watering logic + validation schemas
server/src/db.ts        Drizzle + libSQL client (Turso, or local file in dev)
server/src/auth.ts      Argon2id verification, session cookie, throttling
server/src/schema.ts    Drizzle schema: plants and waterings
drizzle/                SQL migrations
data/app.sql            text dump of the original database (schema + rows)
scripts/hash-password.mjs  generate the Argon2id hash for APP_PASSWORD_HASH
```

## Auth

One password, no accounts. The password is never stored anywhere — only an
**Argon2id** hash of it, supplied as the `APP_PASSWORD_HASH` environment
variable. Hashes are generated with m=65536 KiB, t=3, p=1 and a random
16-byte salt, in standard PHC format, which is stronger than the OWASP
minimum (m=19456, t=2, p=1). Verification runs server-side in the login
function; failed attempts get a generic error plus an artificial delay that
grows with repeated failures from the same address.

On success the server sets a signed, persistent session cookie
(HMAC-SHA256 keyed by `SESSION_SECRET`, HttpOnly, Secure, SameSite=Lax,
Path=/, 180 days), so the password is typed once per device, not per visit.
Renewal slides: once a session is past half its life, activity quietly
issues a fresh 180-day cookie, so regular use stays signed in while an
unused session still expires. The small **Lock** link in the header signs
out immediately. Every API route except login/session requires the cookie,
and rotating `SESSION_SECRET` signs everyone out. Note that hashing can't rescue a weak password — pick a long one.

Generate the hash and a session secret locally:

```sh
bun run hash-password        # prompts, input hidden; prints the PHC hash
openssl rand -base64 48      # a SESSION_SECRET
```

## Environment variables

Names only — set real values in Vercel project settings, never in the repo.
See `.env.example`.

| Variable | What |
| --- | --- |
| `TURSO_DATABASE_URL` | libSQL URL of the Turso database |
| `TURSO_AUTH_TOKEN` | Turso database auth token |
| `APP_PASSWORD_HASH` | Argon2id PHC hash from `bun run hash-password` |
| `SESSION_SECRET` | Random string, 32+ characters |

## Running locally

```sh
bun install
cp .env.example .env   # fill in APP_PASSWORD_HASH and SESSION_SECRET
bun run dev
```

With no `TURSO_DATABASE_URL` set, the server falls back to a local SQLite
file (`local.db`, gitignored; override with `LOCAL_DATABASE_PATH`). The dev
server mounts the `api/` handlers as middleware, so the full app — login
included — runs at the Vite URL. To start from the original data instead of
empty:

```sh
sqlite3 local.db < data/app.sql
```

## Deploying to Vercel

1. Import this repo in Vercel. `vercel.json` already sets the Vite build
   (`bun install`, `bun run build`, output `dist`); the `api/` directory
   deploys as serverless functions automatically.
2. Add a database: in the Vercel dashboard, **Storage → Create Database →
   Turso** (Marketplace integration). Connecting it to the project injects
   `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` as environment variables.
   (Or create a database at turso.tech / with the Turso CLI and set the two
   variables yourself: `turso db show <name> --url` and
   `turso db tokens create <name>`.)
3. Set `APP_PASSWORD_HASH` and `SESSION_SECRET` in the project's
   environment variables (Production, and Preview if you want previews to
   work).
4. Load the existing data into Turso, if you want it (skip to start empty —
   the schema is created on first request):

   ```sh
   turso db shell <database-name> < data/app.sql
   ```

5. Deploy. Every route except login requires the password.

## About the data files

`data/app.sql` is a text dump of the original database — schema plus six
plants and their watering records, nothing else. It recreates the SQLite
file anywhere with `sqlite3 app.db < app.sql`, and loads into Turso as shown
above. (An `app.db` binary may sit next to it in a local checkout; the SQL
dump is the canonical, reviewable copy.) Delete the dump if you'd rather
start empty.
