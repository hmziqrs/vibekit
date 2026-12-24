import { writeAuditLog } from "#lib/server/audit.ts";
import { createLogger } from "#lib/server/logger.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { dispatchWebhooksForEvent } from "#lib/server/webhooks.ts";

const logger = createLogger("events");

export interface EmitEventInput {
  action: string;
  entityId: string;
  entityType: string;
  metadata?: Record<string, unknown>;
  userId: string;
}

export async function emitEvent(db: Db, input: EmitEventInput): Promise<void> {
  await writeAuditLog(db, {
    action: input.action,
    entityId: input.entityId,
    entityType: input.entityType,
    metadata: input.metadata,
    userId: input.userId,
  });

  dispatchWebhooksForEvent(
    db,
    {
      data: {
        entityId: input.entityId,
        entityType: input.entityType,
        ...input.metadata,
      },
      eventType: input.action,
    },
    input.userId,
  ).catch((error) => {
    logger.error("Webhook dispatch failed", {
      action: input.action,
      entityId: input.entityId,
      error,
    });
  });
}
