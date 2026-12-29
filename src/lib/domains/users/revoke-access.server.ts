import { eq } from "drizzle-orm";

import { deleteUserKeys } from "#lib/domains/api-keys/service.server.ts";
import type { Transaction } from "#lib/server/db/client.server.ts";
import { session } from "#lib/server/db/tables/index.ts";

export function revokeAccess(tx: Transaction, userId: string): void {
  tx.delete(session).where(eq(session.userId, userId)).run();
  deleteUserKeys(tx, userId);
}
