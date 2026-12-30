import { notification, notificationPreference } from "#lib/server/db/tables/mail.ts";
import { createLogger } from "#lib/server/logger.ts";
import { transact, type Db } from "#lib/server/db/client.server.ts";
import { enqueue } from "#lib/server/queue/queue.server.ts";
import { uuid } from "#lib/server/uuid.ts";
import { isSameOriginPath } from "#lib/domains/notifications/contract.ts";
import { and, eq, inArray } from "drizzle-orm";

import { isWebPushConfigured } from "#lib/server/push.ts";

import { sendPushNotification } from "./push.server.ts";

const INTEGRATION_DISPATCH_JOB = "integration.dispatch";

const BROADCAST_BATCH = 100;

const logger = createLogger("notifications");

type NotificationType = "error" | "info" | "success" | "warning";

interface CreateNotificationInput {
  body?: string;
  entityId?: string;
  entityType?: string;
  link?: string;
  metadata?: Record<string, unknown>;
  title: string;
  type?: NotificationType;
  userId: string;
}

function sanitizeLink(link: string | undefined): string | null {
  return link && isSameOriginPath(link) ? link : null;
}

export function createNotification(db: Db, input: CreateNotificationInput): Promise<void> {
  return new Promise((resolve) => {
    writeNotification(db, input);
    resolve();
  });
}

function writeNotification(db: Db, input: CreateNotificationInput): void {
  const type = input.entityType ?? "general";
  if (!isChannelEnabled(db, { userId: input.userId, type, channel: "in_app" })) return;

  const safeLink = sanitizeLink(input.link);
  const message = {
    title: input.title,
    ...(input.body === undefined ? {} : { body: input.body }),
    ...(safeLink === null ? {} : { link: safeLink }),
    ...(input.type === undefined ? {} : { type: input.type }),
  };
  transact(db, (tx) => {
    tx.insert(notification)
      .values({
        body: input.body ?? null,
        entityId: input.entityId ?? null,
        entityType: input.entityType ?? null,
        id: uuid(),
        link: safeLink,
        metadata: input.metadata ? JSON.stringify(input.metadata) : null,
        title: input.title,
        type: input.type ?? "info",
        userId: input.userId,
      })
      .run();
    enqueue(tx, { name: INTEGRATION_DISPATCH_JOB, payload: { userId: input.userId, message } });
  });

  if (!isWebPushConfigured()) return;
  if (isChannelEnabled(db, { userId: input.userId, type, channel: "push" })) {
    sendPushNotification(db, input.userId, {
      title: input.title,
      ...(input.body === undefined ? {} : { body: input.body }),
      ...(safeLink === null ? {} : { data: { link: safeLink } }),
    }).catch((error: unknown) => logger.error("Push notification failed", { error, userId: input.userId }));
  }
}

export async function createBroadcast(
  db: Db,
  input: {
    body?: string;
    link?: string;
    target: "admins" | "all";
    title: string;
    type?: NotificationType;
  },
  getUserIds: (target: "admins" | "all") => Promise<string[]>,
): Promise<number> {
  const userIds = await getUserIds(input.target);
  if (userIds.length === 0) return 0;

  const prefs = await db
    .select({ enabled: notificationPreference.enabled, userId: notificationPreference.userId })
    .from(notificationPreference)
    .where(
      and(
        inArray(notificationPreference.userId, userIds),
        eq(notificationPreference.type, "broadcast"),
        eq(notificationPreference.channel, "in_app"),
      ),
    );

  const disabledUserIds = new Set(prefs.filter((p) => !p.enabled).map((p) => p.userId));
  const filteredIds = userIds.filter((uid) => !disabledUserIds.has(uid));

  const values = filteredIds.map((userId) => ({
    body: input.body ?? null,
    entityId: null,
    entityType: "broadcast",
    id: uuid(),
    link: sanitizeLink(input.link),
    metadata: null,
    readAt: null,
    title: input.title,
    type: input.type ?? "info",
    userId,
  }));

  transact(db, (tx) => {
    for (let start = 0; start < values.length; start += BROADCAST_BATCH) {
      tx.insert(notification)
        .values(values.slice(start, start + BROADCAST_BATCH))
        .run();
    }
  });

  return filteredIds.length;
}

function isChannelEnabled(
  db: Db,
  { userId, type, channel }: { userId: string; type: string; channel: "email" | "in_app" | "push" },
): boolean {
  const preference = db
    .select({ enabled: notificationPreference.enabled })
    .from(notificationPreference)
    .where(
      and(
        eq(notificationPreference.userId, userId),
        eq(notificationPreference.type, type),
        eq(notificationPreference.channel, channel),
      ),
    )
    .get();
  return preference?.enabled ?? true;
}

export function isEmailEnabled(db: Db, userId: string, type: string): Promise<boolean> {
  return Promise.resolve(isChannelEnabled(db, { userId, type, channel: "email" }));
}

export async function getNotificationPreferences(
  db: Db,
  userId: string,
): Promise<{ channel: string; enabled: boolean; type: string }[]> {
  const prefs = await db
    .select({
      channel: notificationPreference.channel,
      enabled: notificationPreference.enabled,
      type: notificationPreference.type,
    })
    .from(notificationPreference)
    .where(eq(notificationPreference.userId, userId));

  return prefs;
}

export async function setNotificationPreference(
  db: Db,
  input: {
    channel: "email" | "in_app" | "push";
    enabled: boolean;
    type: string;
    userId: string;
  },
): Promise<void> {
  await db
    .insert(notificationPreference)
    .values({
      channel: input.channel,
      enabled: input.enabled,
      id: uuid(),
      type: input.type,
      userId: input.userId,
    })
    .onConflictDoUpdate({
      set: { enabled: input.enabled },
      target: [notificationPreference.userId, notificationPreference.type, notificationPreference.channel],
    });
}
