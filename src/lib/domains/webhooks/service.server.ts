import { and, asc, eq, sql } from "drizzle-orm";
import type { z } from "zod/v4";

import { transact, type Db } from "#lib/server/db/client.server.ts";
import { auditLog, job, webhookEndpoint } from "#lib/server/db/tables/index.ts";
import { NotFoundError } from "#lib/server/errors.ts";
import { emitEvent } from "./events.server.ts";
import { enqueue } from "#lib/server/queue/queue.server.ts";
import {
  createWebhookEndpoint,
  DELIVER_JOB,
  deleteWebhookEndpoint,
  generateSecret,
  getWebhookEndpoint,
  listWebhookDeliveries,
  sendTestWebhook,
  updateWebhookEndpoint,
} from "./delivery.server.ts";

import { WEBHOOK_EVENT_TYPES, type createWebhookEndpointSchema, type updateWebhookEndpointSchema } from "./contract.ts";

export { emitEvent } from "./events.server.ts";
export {
  listAllDeliveries,
  listWebhookEndpoints,
  processRetryableDeliveries,
  retryWebhookDelivery,
} from "./delivery.server.ts";

const RELAY_WINDOW_MS = 86_400_000;
const RELAY_BATCH = 200;
const EMITTED_DIRECTLY = /^(webhook|integration)\./;
const RELAYED = WEBHOOK_EVENT_TYPES.filter((type) => type !== "*" && !EMITTED_DIRECTLY.test(type));

function announce(db: Db, userId: string, action: string, entityId: string) {
  return emitEvent(db, { action, entityId, entityType: "webhook_endpoint", userId });
}

async function owned(db: Db, id: string, userId: string) {
  const endpoint = await getWebhookEndpoint(db, id, userId);
  if (!endpoint) throw new NotFoundError();
  return endpoint as unknown as typeof webhookEndpoint.$inferSelect;
}

export async function addEndpoint(db: Db, userId: string, input: z.infer<typeof createWebhookEndpointSchema>) {
  const created = await createWebhookEndpoint(db, userId, input);
  await announce(db, userId, "webhook.create", created.id);
  return created;
}

export async function editEndpoint(
  db: Db,
  userId: string,
  id: string,
  input: z.infer<typeof updateWebhookEndpointSchema>,
) {
  if (!(await updateWebhookEndpoint(db, id, userId, input))) throw new NotFoundError();
  await announce(db, userId, "webhook.update", id);
  return { success: true };
}

export async function removeEndpoint(db: Db, userId: string, id: string) {
  await owned(db, id, userId);
  await deleteWebhookEndpoint(db, id, userId);
  await announce(db, userId, "webhook.delete", id);
  return { success: true };
}

export async function testEndpoint(db: Db, userId: string, id: string) {
  return sendTestWebhook(db, await owned(db, id, userId));
}

export async function regenerateSecret(db: Db, userId: string, id: string) {
  await owned(db, id, userId);
  const secret = generateSecret();
  db.update(webhookEndpoint).set({ secret, updatedAt: new Date() }).where(eq(webhookEndpoint.id, id)).run();
  await announce(db, userId, "webhook.secret_regenerated", id);
  return { secret };
}

export async function endpointDeliveries(db: Db, userId: string, id: string, limit: number) {
  await owned(db, id, userId);
  return { deliveries: await listWebhookDeliveries(db, id, limit) };
}

export function relayAuditEvents(db: Db, now = new Date()): number {
  const key = sql<string>`${`${DELIVER_JOB}:`} || ${auditLog.id} || ':' || ${webhookEndpoint.id}`;
  return transact(db, (tx) => {
    const due = tx
      .select({
        action: auditLog.action,
        dedupeKey: key,
        endpointId: webhookEndpoint.id,
        entityId: auditLog.entityId,
        entityType: auditLog.entityType,
        metadata: auditLog.metadata,
      })
      .from(auditLog)
      .innerJoin(webhookEndpoint, eq(webhookEndpoint.userId, auditLog.userId))
      .where(
        and(
          eq(webhookEndpoint.active, true),
          sql`${auditLog.createdAt} >= ${now.getTime() - RELAY_WINDOW_MS}`,
          sql`${auditLog.createdAt} >= ${webhookEndpoint.createdAt}`,
          sql`${auditLog.action} in ${RELAYED}`,
          sql`exists (select 1 from json_each(${webhookEndpoint.events}) where value in ('*', ${auditLog.action}))`,
          sql`not exists (select 1 from ${job} where ${job.dedupeKey} = ${key})`,
        ),
      )
      .orderBy(asc(auditLog.createdAt))
      .limit(RELAY_BATCH)
      .all();
    for (const row of due) {
      const metadata = row.metadata ? (JSON.parse(row.metadata) as Record<string, unknown>) : {};
      const data = { entityId: row.entityId, entityType: row.entityType, ...metadata };
      enqueue(tx, {
        name: DELIVER_JOB,
        payload: { data, endpointId: row.endpointId, eventType: row.action },
        dedupeKey: row.dedupeKey,
      });
    }
    return due.length;
  });
}
