import { and, desc, eq, inArray, isNotNull, isNull, lte, type SQL } from "drizzle-orm";
import type { z } from "zod/v4";

import { writeAuditLog } from "#lib/server/audit.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { dbCount } from "#lib/server/db/helpers.server.ts";
import { user } from "#lib/server/db/tables/auth.ts";
import { notification } from "#lib/server/db/tables/mail.ts";
import { NotFoundError } from "#lib/server/errors.ts";
import { createBroadcast } from "#lib/server/notifications.ts";
import { getUserPushSubscriptions, unsubscribeFromPush } from "#lib/server/push.ts";

import { MAX_BULK_DELETE, NOTIFICATION_TYPES, type broadcastNotificationSchema } from "./contract.ts";

export { createNotification, getNotificationPreferences, isEmailEnabled } from "#lib/server/notifications.ts";
export { setNotificationPreference } from "#lib/server/notifications.ts";
export { getUserPushSubscriptions, sendPushNotification, subscribeToPush } from "#lib/server/push.ts";

export interface ListFilters {
  type?: string | undefined;
  read?: string | undefined;
  archived?: string | undefined;
}

function conditionsFor(userId: string, filters: ListFilters): SQL | undefined {
  const conditions = [
    eq(notification.userId, userId),
    filters.archived === "true" ? isNotNull(notification.archivedAt) : isNull(notification.archivedAt),
  ];
  const type = NOTIFICATION_TYPES.find((candidate) => candidate === filters.type);
  if (type) conditions.push(eq(notification.type, type));
  if (filters.read === "unread") conditions.push(isNull(notification.readAt));
  if (filters.read === "read") conditions.push(isNotNull(notification.readAt));
  return and(...conditions);
}

export async function listNotifications(
  db: Db,
  userId: string,
  options: ListFilters & { limit: number; offset: number },
) {
  const where = conditionsFor(userId, options);
  const [notifications, total] = await Promise.all([
    db
      .select({
        archivedAt: notification.archivedAt,
        body: notification.body,
        createdAt: notification.createdAt,
        entityId: notification.entityId,
        entityType: notification.entityType,
        id: notification.id,
        link: notification.link,
        readAt: notification.readAt,
        title: notification.title,
        type: notification.type,
      })
      .from(notification)
      .where(where)
      .orderBy(desc(notification.createdAt))
      .limit(options.limit)
      .offset(options.offset),
    dbCount(db, notification, where),
  ]);
  return { notifications, total };
}

export function unreadCount(db: Db, userId: string): Promise<number> {
  return dbCount(db, notification, unreadOf(userId));
}

const unreadOf = (userId: string) =>
  and(eq(notification.userId, userId), isNull(notification.readAt), isNull(notification.archivedAt));

export function markAllRead(
  db: Db,
  userId: string,
  shown: { before?: Date | undefined; ids?: string[] | undefined },
): void {
  const { before, ids } = shown;
  db.update(notification)
    .set({ readAt: new Date() })
    .where(
      and(
        unreadOf(userId),
        before ? lte(notification.createdAt, before) : undefined,
        ids ? inArray(notification.id, ids) : undefined,
      ),
    )
    .run();
}

const owned = (userId: string, id: string) => and(eq(notification.id, id), eq(notification.userId, userId));

export function updateOwned(
  db: Db,
  target: { userId: string; id: string },
  change: { readAt?: Date; archivedAt?: Date | null },
): void {
  const row = db
    .update(notification)
    .set(change)
    .where(owned(target.userId, target.id))
    .returning({ id: notification.id })
    .get();
  if (!row) throw new NotFoundError();
}

export function deleteOwned(db: Db, userId: string, id: string): void {
  const row = db.delete(notification).where(owned(userId, id)).returning({ id: notification.id }).get();
  if (!row) throw new NotFoundError();
}

export function deleteMany(db: Db, userId: string, ids: unknown[]): number {
  const wanted = ids.filter((id): id is string => typeof id === "string" && id.length > 0).slice(0, MAX_BULK_DELETE);
  if (wanted.length === 0) return 0;
  db.delete(notification)
    .where(and(eq(notification.userId, userId), inArray(notification.id, wanted)))
    .run();
  return wanted.length;
}

export function deleteAll(db: Db, userId: string): void {
  db.delete(notification).where(eq(notification.userId, userId)).run();
}

export async function removeOwnSubscription(db: Db, userId: string, endpoint: string): Promise<void> {
  const subscriptions = await getUserPushSubscriptions(db, userId);
  if (!subscriptions.some((entry) => entry.endpoint === endpoint)) throw new NotFoundError();
  await unsubscribeFromPush(db, endpoint);
}

async function recipients(db: Db, target: "admins" | "all"): Promise<string[]> {
  const conditions = [isNull(user.deletedAt)];
  if (target === "admins") conditions.push(eq(user.role, "admin"));
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(and(...conditions));
  return rows.map((row) => row.id);
}

export async function broadcast(
  db: Db,
  actorId: string,
  input: z.infer<typeof broadcastNotificationSchema>,
): Promise<number> {
  const { body, link, target, title, type } = input;
  const recipientCount = await createBroadcast(
    db,
    { target, title, type, ...(body === undefined ? {} : { body }), ...(link === undefined ? {} : { link }) },
    (audience) => recipients(db, audience),
  );
  await writeAuditLog(db, {
    action: "notification.broadcast",
    entityId: "broadcast",
    entityType: "notification",
    metadata: { body, link, recipientCount, target, title },
    userId: actorId,
  });
  return recipientCount;
}
