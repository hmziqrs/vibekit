import { writeAuditLog } from "#lib/server/audit.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { auditLog, securityEvent } from "#lib/server/db/tables/index.ts";
import { desc, eq } from "drizzle-orm";

export { writeAuditLog };

export function listSecurityEvents(db: Db, userId: string, limit: number) {
  return db
    .select({
      createdAt: securityEvent.createdAt,
      eventType: securityEvent.eventType,
      id: securityEvent.id,
      ipAddress: securityEvent.ipAddress,
      metadata: securityEvent.metadata,
      userAgent: securityEvent.userAgent,
    })
    .from(securityEvent)
    .where(eq(securityEvent.userId, userId))
    .orderBy(desc(securityEvent.createdAt))
    .limit(limit)
    .all();
}

export function listAuditEntries(db: Db, userId: string, limit: number) {
  return db
    .select({
      action: auditLog.action,
      createdAt: auditLog.createdAt,
      entityId: auditLog.entityId,
      entityType: auditLog.entityType,
      id: auditLog.id,
      metadata: auditLog.metadata,
    })
    .from(auditLog)
    .where(eq(auditLog.userId, userId))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit)
    .all();
}
