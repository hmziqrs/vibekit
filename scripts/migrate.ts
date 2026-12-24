import { migrateDatabase } from "#lib/server/db/migrate.server.ts";

try {
  console.log(JSON.stringify(migrateDatabase(process.env["DATABASE_PATH"] ?? "data/vibekit.db")));
} catch (error) {
  console.error(error);
  process.exit(1);
}
