import type { Transaction } from "#lib/server/db/client.server.ts";
import { auditLog } from "#lib/server/db/tables/index.ts";

export interface AuditEntry {
  action: string;
  entityId: string;
  entityType: "blog_post" | "blog_section" | "blog_series" | "blog_tag";
  metadata: Record<string, unknown>;
  userId: string;
}

export function record(tx: Transaction, { metadata, ...entry }: AuditEntry): void {
  tx.insert(auditLog)
    .values({ ...entry, metadata: JSON.stringify(metadata) })
    .run();
}
