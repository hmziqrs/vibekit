import { eq } from "drizzle-orm";
import webpush from "web-push";

import { pushSubscription } from "./db/tables/mail.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { uuid } from "./uuid.ts";

let configured = false;

export function configureWebPush(vapidPublicKey: string, vapidPrivateKey: string, vapidSubject: string) {
  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
  configured = true;
}

export function isWebPushConfigured(): boolean {
  return configured;
}

export async function subscribeToPush(
  db: Db,
  input: {
    auth: string;
    endpoint: string;
    p256dh: string;
    userAgent?: string;
    userId: string;
  },
) {
  const id = uuid();
  await db
    .insert(pushSubscription)
    .values({
      auth: input.auth,
      endpoint: input.endpoint,
      id,
      p256dh: input.p256dh,
      userAgent: input.userAgent ?? null,
      userId: input.userId,
    })
    .onConflictDoUpdate({
      set: { auth: input.auth, p256dh: input.p256dh, userAgent: input.userAgent ?? null, userId: input.userId },
      target: [pushSubscription.endpoint],
    });

  return { id };
}

export async function unsubscribeFromPush(db: Db, endpoint: string) {
  await db.delete(pushSubscription).where(eq(pushSubscription.endpoint, endpoint));
}

export async function getUserPushSubscriptions(db: Db, userId: string) {
  return db.select().from(pushSubscription).where(eq(pushSubscription.userId, userId)).limit(50);
}

export async function sendPushNotification(
  db: Db,
  userId: string,
  payload: {
    body?: string;
    data?: Record<string, unknown>;
    icon?: string;
    title: string;
  },
) {
  const subs = await getUserPushSubscriptions(db, userId);
  const results = await Promise.allSettled(
    subs.map((sub) =>
      webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { auth: sub.auth, p256dh: sub.p256dh },
        },
        JSON.stringify(payload),
      ),
    ),
  );

  const invalidSubs = results
    .map((result, index) => {
      if (result.status === "rejected") {
        const error = result.reason as { statusCode?: number };
        if (error.statusCode === 410 || error.statusCode === 404) {
          return subs[index];
        }
      }
      return null;
    })
    .filter((s): s is (typeof subs)[0] => s !== null);

  if (invalidSubs.length > 0) {
    await Promise.all(
      invalidSubs.map((sub) => db.delete(pushSubscription).where(eq(pushSubscription.endpoint, sub.endpoint))),
    );
  }

  return {
    sent: results.filter((r) => r.status === "fulfilled").length,
    total: subs.length,
  };
}
