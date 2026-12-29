import { deleteUserKeys } from "#lib/domains/api-keys/service.server.ts";
import { deleteUserSessions } from "#lib/domains/auth/service.server.ts";
import type { Transaction } from "#lib/server/db/client.server.ts";

export function revokeAccess(tx: Transaction, userId: string): void {
  deleteUserSessions(tx, userId);
  deleteUserKeys(tx, userId);
}
