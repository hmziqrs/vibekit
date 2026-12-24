import { eq } from "drizzle-orm";

import type { Transaction } from "#lib/server/db/client.server.ts";
import { apiKey, session } from "#lib/server/db/tables/index.ts";

export function revokeAccess(tx: Transaction, userId: string): void {
  tx.delete(session).where(eq(session.userId, userId)).run();
  tx.delete(apiKey).where(eq(apiKey.userId, userId)).run();
}
