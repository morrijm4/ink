import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const wateringOut = z.object({
  id: z.number(),
  wateredAt: z.string(),
  note: z.string().nullable(),
});

export const Actions = {
  listPlants: defineAction({
    description: "Lists every plant with its full watering history, newest watering first.",
    request: z.object({}),
    response: z.object({
      plants: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          location: z.string().nullable(),
          waterings: z.array(wateringOut),
        }),
      ),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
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
    },
  }),

  addPlant: defineAction({
    description: "Adds a plant, optionally with a location and a last-watered instant.",
    request: z.object({
      name: z.string().trim().min(1).max(80),
      location: z.string().trim().max(120).nullable(),
      wateredAt: z.string().nullable(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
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
      ctx.invalidateQueries();
      return { id: plant.id };
    },
  }),

  updatePlant: defineAction({
    description: "Renames a plant or changes where it lives.",
    request: z.object({
      id: z.number().int(),
      name: z.string().trim().min(1).max(80),
      location: z.string().trim().max(120).nullable(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.plants)
        .set({ name: args.name, location: args.location || null })
        .where(eq(schema.plants.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deletePlant: defineAction({
    description: "Removes a plant and its whole watering history.",
    request: z.object({ id: z.number().int() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.batch([
        db.delete(schema.waterings).where(eq(schema.waterings.plantId, args.id)),
        db.delete(schema.plants).where(eq(schema.plants.id, args.id)),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  waterNow: defineAction({
    description: "Records that a plant was watered right now; returns the entry id so it can be undone.",
    request: z.object({ plantId: z.number().int() }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.waterings)
        .values({ plantId: args.plantId, wateredAt: new Date() })
        .returning();
      if (!row) throw new Error("Couldn't record the watering.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  addWatering: defineAction({
    description: "Backfills an earlier watering for a plant, with an optional note.",
    request: z.object({
      plantId: z.number().int(),
      wateredAt: z.string().min(1),
      note: z.string().trim().max(200).nullable(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.waterings)
        .values({
          plantId: args.plantId,
          wateredAt: new Date(args.wateredAt),
          note: args.note || null,
        })
        .returning();
      if (!row) throw new Error("Couldn't record the watering.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateWatering: defineAction({
    description: "Fixes a watering entry's date or note.",
    request: z.object({
      id: z.number().int(),
      wateredAt: z.string().min(1),
      note: z.string().trim().max(200).nullable(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.waterings)
        .set({ wateredAt: new Date(args.wateredAt), note: args.note || null })
        .where(eq(schema.waterings.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteWatering: defineAction({
    description: "Removes one watering entry; also serves as undo right after watering.",
    request: z.object({ id: z.number().int() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.waterings).where(eq(schema.waterings.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
