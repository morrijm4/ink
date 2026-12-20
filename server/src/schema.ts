import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const plants = sqliteTable("plants", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  location: text("location"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const waterings = sqliteTable("waterings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  plantId: integer("plant_id").notNull(),
  wateredAt: integer("watered_at", { mode: "timestamp_ms" }).notNull(),
  note: text("note"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
