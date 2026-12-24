import { openDatabase } from "#lib/server/db/client.server.ts";
import { migrateDatabase } from "#lib/server/db/migrate.server.ts";
import { tempDirectory } from "#root/tests/db/temp-database.ts";

export function temporaryDatabase() {
  const directory = tempDirectory();
  const path = directory.path("test.db");
  migrateDatabase(path);
  const connection = openDatabase(path);
  return {
    db: connection.db,
    path,
    directory,
    remove() {
      connection.close();
      directory.remove();
    },
  };
}
