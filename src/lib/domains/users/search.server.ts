import type { Db } from "#lib/server/db/client.server.ts";
import { createLogger } from "#lib/server/logger.ts";
import { deindexEntity, indexUser } from "#lib/server/search/indexer.ts";

const logger = createLogger("users");

export async function indexAccount(db: Db, userId: string): Promise<void> {
  try {
    await indexUser(db, userId);
  } catch (error) {
    logger.error("Search index failed", { error });
  }
}

export async function deindexAccount(db: Db, userId: string): Promise<void> {
  try {
    await deindexEntity(db, userId, "user");
  } catch (error) {
    logger.error("Search deindex failed", { error });
  }
}
