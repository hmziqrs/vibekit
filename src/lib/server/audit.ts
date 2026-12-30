import { auditLog } from "#lib/server/db/tables/index.ts";
import type { Db, Transaction } from "#lib/server/db/client.server.ts";

interface AuditEntry {
  action: string;
  entityId: string;
  entityType: string;
  metadata?: unknown;
  userId: string | null;
}

const rowOf = ({ metadata, ...entry }: AuditEntry) => ({
  ...entry,
  metadata: metadata ? JSON.stringify(metadata) : null,
});

export function recordAudit(tx: Transaction, entry: AuditEntry): void {
  tx.insert(auditLog).values(rowOf(entry)).run();
}

export async function writeAuditLog(db: Db, entry: AuditEntry): Promise<void> {
  await db.insert(auditLog).values(rowOf(entry));
}
