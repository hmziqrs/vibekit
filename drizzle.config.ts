import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  out: "./drizzle",
  schema: "./src/lib/server/db/tables/index.ts",
  strict: true,
  dbCredentials: { url: process.env.DATABASE_PATH ?? "data/vibekit.db" },
});
