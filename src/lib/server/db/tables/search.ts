import { sql } from "drizzle-orm";
import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const searchContent = sqliteTable(
  "search_content",
  {
    id: integer("id").primaryKey(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    title: text("title").notNull(),
    content: text("content").notNull(),
    metadata: text("metadata").default("{}"),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).default(
      sql`(cast(unixepoch('subsecond') * 1000 as integer))`,
    ),
  },
  (table) => [uniqueIndex("search_content_entity_idx").on(table.entityType, table.entityId)],
);
