import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureSchema, getDb } from "./db.js";
import * as schema from "./schema.js";

const isoDate = z
  .string()
  .min(1)
  .refine((s) => !Number.isNaN(new Date(s).getTime()), "Invalid date");

export const addPlantInput = z.object({
  name: z.string().trim().min(1).max(80),
  location: z.string().trim().max(120).nullable(),
  wateredAt: isoDate.nullable(),
});

export const updatePlantInput = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(1).max(80),
  location: z.string().trim().max(120).nullable(),
});

export const idInput = z.object({ id: z.number().int().positive() });

export const waterNowInput = z.object({ plantId: z.number().int().positive() });

export const addWateringInput = z.object({
  plantId: z.number().int().positive(),
  wateredAt: isoDate,
  note: z.string().trim().max(200).nullable(),
});

export const updateWateringInput = z.object({
  id: z.number().int().positive(),
  wateredAt: isoDate,
  note: z.string().trim().max(200).nullable(),
});

export class NotFoundError extends Error {}

async function requirePlant(id: number) {
  const db = getDb();
  const [plant] = await db
    .select({ id: schema.plants.id })
    .from(schema.plants)
    .where(eq(schema.plants.id, id));
  if (!plant) throw new NotFoundError("Plant not found");
}

export async function listPlants() {
  await ensureSchema();
  const db = getDb();
  const plants = await db.select().from(schema.plants).orderBy(asc(schema.plants.id));
  const waterings = await db
    .select()
    .from(schema.waterings)
    .orderBy(desc(schema.waterings.wateredAt), desc(schema.waterings.id));
  return {
    plants: plants.map((p) => ({
      id: p.id,
      name: p.name,
      location: p.location,
      waterings: waterings
        .filter((w) => w.plantId === p.id)
        .map((w) => ({ id: w.id, wateredAt: w.wateredAt.toISOString(), note: w.note })),
    })),
  };
}

export async function addPlant(args: z.infer<typeof addPlantInput>) {
  await ensureSchema();
  const db = getDb();
  const [plant] = await db
    .insert(schema.plants)
    .values({ name: args.name, location: args.location || null })
    .returning();
  if (!plant) throw new Error("Couldn't add the plant.");
  if (args.wateredAt) {
    await db.insert(schema.waterings).values({
      plantId: plant.id,
      wateredAt: new Date(args.wateredAt),
    });
  }
  return { id: plant.id };
}

export async function updatePlant(args: z.infer<typeof updatePlantInput>) {
  await ensureSchema();
  await requirePlant(args.id);
  const db = getDb();
  await db
    .update(schema.plants)
    .set({ name: args.name, location: args.location || null })
    .where(eq(schema.plants.id, args.id));
  return { ok: true };
}

export async function deletePlant(args: z.infer<typeof idInput>) {
  await ensureSchema();
  await requirePlant(args.id);
  const db = getDb();
  await db.delete(schema.waterings).where(eq(schema.waterings.plantId, args.id));
  await db.delete(schema.plants).where(eq(schema.plants.id, args.id));
  return { ok: true };
}

export async function waterNow(args: z.infer<typeof waterNowInput>) {
  await ensureSchema();
  await requirePlant(args.plantId);
  const db = getDb();
  const [row] = await db
    .insert(schema.waterings)
    .values({ plantId: args.plantId, wateredAt: new Date() })
    .returning();
  if (!row) throw new Error("Couldn't record the watering.");
  return { id: row.id };
}

export async function addWatering(args: z.infer<typeof addWateringInput>) {
  await ensureSchema();
  await requirePlant(args.plantId);
  const db = getDb();
  const [row] = await db
    .insert(schema.waterings)
    .values({
      plantId: args.plantId,
      wateredAt: new Date(args.wateredAt),
      note: args.note || null,
    })
    .returning();
  if (!row) throw new Error("Couldn't record the watering.");
  return { id: row.id };
}

export async function updateWatering(args: z.infer<typeof updateWateringInput>) {
  await ensureSchema();
  const db = getDb();
  const updated = await db
    .update(schema.waterings)
    .set({ wateredAt: new Date(args.wateredAt), note: args.note || null })
    .where(eq(schema.waterings.id, args.id))
    .returning({ id: schema.waterings.id });
  if (updated.length === 0) throw new NotFoundError("Watering not found");
  return { ok: true };
}

export async function deleteWatering(args: z.infer<typeof idInput>) {
  await ensureSchema();
  const db = getDb();
  const deleted = await db
    .delete(schema.waterings)
    .where(eq(schema.waterings.id, args.id))
    .returning({ id: schema.waterings.id });
  if (deleted.length === 0) throw new NotFoundError("Watering not found");
  return { ok: true };
}
