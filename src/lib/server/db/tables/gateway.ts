import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const rateLimitLog = sqliteTable("rate_limit_log", {
  count: integer("count").notNull().default(1),
  key: text("key").primaryKey(),
  resetAt: integer("reset_at").notNull(),
});
