import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";

import type { Db } from "#lib/server/db/client.server.ts";
import * as schema from "#lib/server/db/tables/index.ts";

const migrationsFolder = Bun.fileURLToPath(import.meta.resolve("#root/drizzle/meta/_journal.json")).replace(
  /[\\/]meta[\\/]_journal\.json$/,
  "",
);

export function createTestDb(): Db {
  const sqlite = new Database(":memory:", { strict: true });
  sqlite.run("PRAGMA foreign_keys = ON");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder });
  return db;
}
