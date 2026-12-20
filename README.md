# Plant Watering — Ink

A minimal plant watering tracker. One row per plant: a large number for days
since it was last watered, the name, and a droplet to tap when you water it.
The plant that has waited longest sits first. Paper white, black type,
hairline rules, almost no words.

## What it does

- Add a plant with an optional location and last-watered date (not sure, just
  now, or a picked date)
- Record a watering with one tap, with undo
- Per-plant history, including backfilling earlier waterings with a note
- Fix or remove a mistaken entry, edit or remove a plant

## Stack

- **React 19** and **TypeScript** on the client, styled with **Tailwind CSS 4**
- **TanStack Query** for data fetching and cache invalidation
- **SQLite** for storage, accessed through **Drizzle ORM** with versioned SQL
  migrations in `drizzle/`
- Typed TypeScript **server actions** in `server/src/actions.ts`, with **Zod**
  schemas validating every request and response

## Layout

```
client/src/App.tsx      the whole UI: list, sheets, forms
client/src/api.ts       typed client for the server actions
client/src/theme.css    Tailwind setup and the monochrome tokens
server/src/actions.ts   list/add/edit plants, record and fix waterings
server/src/schema.ts    Drizzle schema: plants and waterings
drizzle/                SQL migrations
```

## Running it

This app was built to run inside Muse, and it depends on `@hatch/space-sdk`,
which isn't published publicly — `package.json` points at a local path for it,
so a plain `bun install` outside that environment won't resolve. The SDK
provides the action runtime, the database handle, the client bundling in
`client/build.mjs`, and the hosting shell.

The app code itself is ordinary React and Drizzle, so porting it isn't much
work: replace the SDK's `defineAction`/`ctx.db` with your own HTTP handlers
and a Drizzle SQLite connection, swap `client/src/api.ts` for plain `fetch`
calls, and bundle the client with Vite or Bun. The migrations in `drizzle/`
create the schema from scratch.

The live database is included under `data/`: `app.db` is the SQLite file
itself, and `app.sql` is a text dump of the same contents (schema plus rows),
so the data can be restored with `sqlite3 app.db < app.sql` anywhere the
binary doesn't travel well. It holds six plants and their watering records —
nothing else. Delete both files if you'd rather start empty; the migrations
recreate the schema.
