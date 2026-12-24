import { auditLog } from "#lib/server/db/tables/index.ts";
import type { Db } from "#lib/server/db/client.server.ts";

export async function writeAuditLog(
  db: Db,
  entry: {
    action: string;
    entityType: string;
    entityId: string;
    userId: string | null;
    metadata?: unknown;
  },
) {
  await db.insert(auditLog).values({
    action: entry.action,
    entityId: entry.entityId,
    entityType: entry.entityType,
    metadata: entry.metadata ? JSON.stringify(entry.metadata) : null,
    userId: entry.userId,
  });
}
