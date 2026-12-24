import { webhookDelivery, webhookEndpoint } from "#lib/server/db/tables/index.ts";
import { safeFetch, type SafeFetchInit } from "#lib/server/http/safe-fetch.server.ts";
import { enqueue } from "#lib/server/queue/queue.server.ts";
import { createLogger } from "#lib/server/logger.ts";
import { transact, type Db } from "#lib/server/db/client.server.ts";
import { uuid } from "#lib/server/uuid.ts";
import { and, desc, eq, lte, ne } from "drizzle-orm";

const logger = createLogger("webhooks");

const MAX_RETRIES = 5;
const BACKOFF_BASE_MS = 1000;
const SEND_TIMEOUT_MS = 10_000;
const CLAIM_MS = 60_000;
const STORED_BODY_LENGTH = 10_000;
export const DELIVER_JOB = "webhook.deliver";

function generateSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return `whsec_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

async function hmacSign(payload: string, secret: string, timestamp: number): Promise<string> {
  const signedPayload = `${timestamp}.${payload}`;
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret.replace("whsec_", ""));
  const key = await crypto.subtle.importKey("raw", keyData, { hash: "SHA-256", name: "HMAC" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(signedPayload));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function getBackoffDelay(attemptCount: number): number {
  return Math.min(BACKOFF_BASE_MS * 5 ** attemptCount, 60_000);
}

export interface WebhookPayload {
  data: Record<string, unknown>;
  eventType: string;
  occurredAt: number;
  webhookId: string;
}

export async function createWebhookEndpoint(
  db: Db,
  userId: string,
  input: { description?: string; events: string[]; url: string },
) {
  const id = uuid();
  const secret = generateSecret();

  await db.insert(webhookEndpoint).values({
    active: true,
    createdAt: new Date(),
    description: input.description ?? null,
    events: input.events,
    id,
    secret,
    updatedAt: new Date(),
    url: input.url,
    userId,
  });

  return { id, secret, url: input.url };
}

export async function listWebhookEndpoints(db: Db, userId: string) {
  return db
    .select({
      active: webhookEndpoint.active,
      createdAt: webhookEndpoint.createdAt,
      description: webhookEndpoint.description,
      events: webhookEndpoint.events,
      id: webhookEndpoint.id,
      updatedAt: webhookEndpoint.updatedAt,
      url: webhookEndpoint.url,
      userId: webhookEndpoint.userId,
    })
    .from(webhookEndpoint)
    .where(eq(webhookEndpoint.userId, userId))
    .orderBy(desc(webhookEndpoint.createdAt));
}

export async function updateWebhookEndpoint(
  db: Db,
  endpointId: string,
  userId: string,
  input: { active?: boolean; description?: string; events?: string[]; url?: string },
) {
  const rows = await db
    .select()
    .from(webhookEndpoint)
    .where(and(eq(webhookEndpoint.id, endpointId), eq(webhookEndpoint.userId, userId)));

  const existing = rows[0] as { id: string } | undefined;
  if (!existing) return null;

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (input.url !== undefined) updates.url = input.url;
  if (input.events !== undefined) updates.events = input.events;
  if (input.description !== undefined) updates.description = input.description;
  if (input.active !== undefined) updates.active = input.active;

  await db.update(webhookEndpoint).set(updates).where(eq(webhookEndpoint.id, endpointId));

  return { id: endpointId };
}

export async function deleteWebhookEndpoint(db: Db, endpointId: string, userId: string) {
  await db.delete(webhookEndpoint).where(and(eq(webhookEndpoint.id, endpointId), eq(webhookEndpoint.userId, userId)));
}

export async function getWebhookEndpoint(db: Db, endpointId: string, userId: string) {
  const rows = await db
    .select()
    .from(webhookEndpoint)
    .where(and(eq(webhookEndpoint.id, endpointId), eq(webhookEndpoint.userId, userId)));

  return (rows[0] as Record<string, unknown> | undefined) ?? null;
}

interface Endpoint {
  id: string;
  secret: string;
  url: string;
}

export interface DeliveryOptions {
  id?: string;
  resolve?: SafeFetchInit["resolve"];
}

export interface DeliveryResult {
  id: string;
  status: "failed" | "retrying" | "success";
}

async function attempt(
  db: Db,
  endpoint: Endpoint,
  delivery: { id: string; payload: string; attemptCount: number },
  resolve: SafeFetchInit["resolve"],
): Promise<DeliveryResult> {
  const { id, payload, attemptCount } = delivery;
  const sentAt = Date.now();
  const signature = await hmacSign(payload, endpoint.secret, sentAt);
  let statusCode: number | null = null;
  let responseBody: string | null = null;
  let ok = false;
  try {
    const response = await safeFetch(endpoint.url, {
      body: payload,
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-ID": id,
        "X-Webhook-Signature": `sha256=${signature}`,
        "X-Webhook-Timestamp": String(sentAt),
      },
      method: "POST",
      timeoutMs: SEND_TIMEOUT_MS,
      ...(resolve ? { resolve } : {}),
    });
    statusCode = response.status;
    responseBody = (await response.text()).slice(0, STORED_BODY_LENGTH);
    ({ ok } = response);
  } catch (error) {
    logger.error(`Webhook delivery ${id} failed`, { deliveryId: id, error });
  }
  const retry = !ok && attemptCount < MAX_RETRIES;
  let status: DeliveryResult["status"] = retry ? "retrying" : "failed";
  if (ok) status = "success";
  db.update(webhookDelivery)
    .set({
      nextRetryAt: retry ? new Date(Date.now() + getBackoffDelay(attemptCount)) : null,
      responseBody,
      status,
      statusCode,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(webhookDelivery.id, id),
        eq(webhookDelivery.attemptCount, attemptCount),
        ne(webhookDelivery.status, "success"),
      ),
    )
    .run();
  return { id, status };
}

export async function deliverWebhook(
  db: Db,
  endpoint: Endpoint,
  eventType: string,
  data: Record<string, unknown>,
  options: DeliveryOptions = {},
): Promise<DeliveryResult> {
  const id = options.id ?? uuid();
  const payload: WebhookPayload = { data, eventType, occurredAt: Date.now(), webhookId: id };
  db.insert(webhookDelivery)
    .values({
      attemptCount: 1,
      createdAt: new Date(),
      endpointId: endpoint.id,
      eventType,
      id,
      nextRetryAt: new Date(Date.now() + CLAIM_MS),
      payload: payload as unknown as Record<string, unknown>,
      status: "retrying",
      updatedAt: new Date(),
    })
    .run();
  return attempt(db, endpoint, { id, payload: JSON.stringify(payload), attemptCount: 1 }, options.resolve);
}

export function enqueueWebhookDeliveries(
  db: Db,
  event: { data: Record<string, unknown>; eventType: string },
  userId?: string,
): number {
  const { eventType, data } = event;
  const conditions = [eq(webhookEndpoint.active, true)];
  if (userId) conditions.push(eq(webhookEndpoint.userId, userId));
  return transact(db, (tx) => {
    const matching = tx
      .select({ events: webhookEndpoint.events, id: webhookEndpoint.id })
      .from(webhookEndpoint)
      .where(and(...conditions))
      .all()
      .filter((endpoint) => endpoint.events.includes("*") || endpoint.events.includes(eventType));
    for (const endpoint of matching) {
      enqueue(tx, { name: DELIVER_JOB, payload: { data, endpointId: endpoint.id, eventType } });
    }
    return matching.length;
  });
}

export function dispatchWebhooksForEvent(
  db: Db,
  event: { data: Record<string, unknown>; eventType: string },
  userId?: string,
) {
  return Promise.try(() => enqueueWebhookDeliveries(db, event, userId));
}

export async function retryWebhookDelivery(db: Db, deliveryId: string, options: DeliveryOptions = {}) {
  const delivery = db.select().from(webhookDelivery).where(eq(webhookDelivery.id, deliveryId)).get();
  if (!delivery || delivery.status === "success") return null;

  const endpoint = db.select().from(webhookEndpoint).where(eq(webhookEndpoint.id, delivery.endpointId)).get();
  if (!endpoint?.active) {
    db.update(webhookDelivery)
      .set({ nextRetryAt: null, status: "failed", updatedAt: new Date() })
      .where(eq(webhookDelivery.id, deliveryId))
      .run();
    return null;
  }

  if (delivery.status === "retrying" && delivery.attemptCount >= MAX_RETRIES) {
    db.update(webhookDelivery)
      .set({ nextRetryAt: null, status: "failed", updatedAt: new Date() })
      .where(and(eq(webhookDelivery.id, deliveryId), eq(webhookDelivery.attemptCount, delivery.attemptCount)))
      .run();
    return null;
  }

  const attemptCount = delivery.attemptCount + 1;
  const claimed = db
    .update(webhookDelivery)
    .set({ attemptCount, nextRetryAt: new Date(Date.now() + CLAIM_MS), status: "retrying", updatedAt: new Date() })
    .where(and(eq(webhookDelivery.id, deliveryId), eq(webhookDelivery.attemptCount, delivery.attemptCount)))
    .returning({ id: webhookDelivery.id })
    .all();
  if (claimed.length === 0) return null;

  return attempt(
    db,
    endpoint,
    { id: deliveryId, payload: JSON.stringify(delivery.payload), attemptCount },
    options.resolve,
  );
}

export async function listWebhookDeliveries(db: Db, endpointId: string, limit = 50) {
  return db
    .select()
    .from(webhookDelivery)
    .where(eq(webhookDelivery.endpointId, endpointId))
    .orderBy(desc(webhookDelivery.createdAt))
    .limit(limit);
}

export async function listAllDeliveries(db: Db, options?: { eventType?: string; limit?: number; status?: string }) {
  const limit = options?.limit ?? 50;

  const conditions = [];
  if (options?.eventType) {
    conditions.push(eq(webhookDelivery.eventType, options.eventType));
  }
  if (options?.status) {
    conditions.push(eq(webhookDelivery.status, options.status as "failed" | "pending" | "retrying" | "success"));
  }

  if (conditions.length > 0) {
    return db
      .select()
      .from(webhookDelivery)
      .where(and(...conditions))
      .orderBy(desc(webhookDelivery.createdAt))
      .limit(limit);
  }

  return db.select().from(webhookDelivery).orderBy(desc(webhookDelivery.createdAt)).limit(limit);
}

export async function sendTestWebhook(db: Db, endpoint: { id: string; secret: string; url: string }) {
  return deliverWebhook(db, endpoint, "webhook.test", {
    message: "Test webhook from Vibekit",
    timestamp: new Date().toISOString(),
  });
}

export async function processRetryableDeliveries(db: Db, limit = 25): Promise<{ retried: number; failed: number }> {
  const now = new Date();
  const retryable = await db
    .select({ id: webhookDelivery.id })
    .from(webhookDelivery)
    .where(and(eq(webhookDelivery.status, "retrying"), lte(webhookDelivery.nextRetryAt, now)))
    .limit(limit);

  let retried = 0;
  let failed = 0;

  for (const delivery of retryable) {
    try {
      const result = await retryWebhookDelivery(db, delivery.id);
      if (result?.status === "retrying" || result?.status === "success") {
        retried++;
      } else {
        failed++;
      }
    } catch {
      failed++;
    }
  }

  return { failed, retried };
}

export { generateSecret, hmacSign };
