import { blocksOrganizationRemoval } from "#lib/server/billing/subscription-service.ts";
import { transact, type Db } from "#lib/server/db/client.server.ts";
import { dbCount } from "#lib/server/db/helpers.server.ts";
import {
  announcement,
  apiKey,
  auditLog,
  blogPost,
  item,
  loginAttempt,
  oauthState,
  organization,
  subscription,
  user,
} from "#lib/server/db/tables/index.ts";
import { cleanupExpiredOAuthStates } from "#lib/server/integrations/oauth.ts";
import { purgeAbandonedUploads } from "#lib/server/upload-session.ts";
import { and, eq, isNotNull, lt, lte, notInArray } from "drizzle-orm";

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

interface CleanupResult {
  cutoff: string;
  announcements: { activated: number; deactivated: number };
  expiredBans: number;
  purged: {
    apiKeys: number;
    items: number;
    loginAttempts: number;
    oAuthStates: number;
    organizations: number;
    posts: number;
    uploads: number;
  };
}

function purgePosts(db: Db, cutoff: Date): number {
  return transact(db, (tx) =>
    tx
      .delete(blogPost)
      .where(and(isNotNull(blogPost.deletedAt), lt(blogPost.deletedAt, cutoff)))
      .returning({ id: blogPost.id })
      .all(),
  ).length;
}

function purgeItems(db: Db, cutoff: Date): number {
  return transact(db, (tx) =>
    tx
      .delete(item)
      .where(and(isNotNull(item.deletedAt), lt(item.deletedAt, cutoff)))
      .returning({ id: item.id })
      .all(),
  ).length;
}

function purgeOrganizations(db: Db, cutoff: Date): number {
  return transact(db, (tx) => {
    const subscribed = tx
      .select({ id: subscription.organizationId })
      .from(subscription)
      .where(and(isNotNull(subscription.organizationId), blocksOrganizationRemoval()));
    return tx
      .delete(organization)
      .where(
        and(
          isNotNull(organization.deletedAt),
          lt(organization.deletedAt, cutoff),
          notInArray(organization.id, subscribed),
        ),
      )
      .returning({ id: organization.id })
      .all();
  }).length;
}

function expireBans(db: Db, now: Date): number {
  return transact(db, (tx) => {
    const unbanned = tx
      .update(user)
      .set({ banExpiresAt: null, banReason: null, status: "active" })
      .where(and(eq(user.status, "suspended"), isNotNull(user.banExpiresAt), lt(user.banExpiresAt, now)))
      .returning({ id: user.id })
      .all();
    for (const { id } of unbanned) {
      tx.insert(auditLog)
        .values({
          action: "user.unban",
          entityId: id,
          entityType: "user",
          metadata: JSON.stringify({ reason: "auto_expired" }),
          userId: null,
        })
        .run();
    }
    return unbanned;
  }).length;
}

function purgeApiKeys(db: Db, now: Date): number {
  return transact(db, (tx) =>
    tx
      .delete(apiKey)
      .where(and(isNotNull(apiKey.expiresAt), lt(apiKey.expiresAt, now)))
      .returning({ id: apiKey.id })
      .all(),
  ).length;
}

function purgeLoginAttempts(db: Db, cutoff: Date): number {
  return transact(db, (tx) =>
    tx.delete(loginAttempt).where(lt(loginAttempt.lastAttemptAt, cutoff)).returning({ id: loginAttempt.id }).all(),
  ).length;
}

function toggleAnnouncements(db: Db, now: Date): CleanupResult["announcements"] {
  return transact(db, (tx) => {
    const activated = tx
      .update(announcement)
      .set({ isActive: true })
      .where(and(eq(announcement.isActive, false), isNotNull(announcement.startsAt), lte(announcement.startsAt, now)))
      .returning({ id: announcement.id })
      .all();
    const deactivated = tx
      .update(announcement)
      .set({ isActive: false })
      .where(and(eq(announcement.isActive, true), isNotNull(announcement.endsAt), lte(announcement.endsAt, now)))
      .returning({ id: announcement.id })
      .all();
    return { activated: activated.length, deactivated: deactivated.length };
  });
}

async function purgeOAuthStates(db: Db): Promise<number> {
  const before = await dbCount(db, oauthState);
  await cleanupExpiredOAuthStates(db);
  return before - (await dbCount(db, oauthState));
}

export async function runCleanup(db: Db, now = new Date()): Promise<CleanupResult> {
  const cutoff = new Date(now.getTime() - RETENTION_MS);
  const posts = purgePosts(db, cutoff);
  const items = purgeItems(db, cutoff);
  const organizations = purgeOrganizations(db, cutoff);
  const expiredBans = expireBans(db, now);
  const apiKeys = purgeApiKeys(db, now);
  const loginAttempts = purgeLoginAttempts(db, cutoff);
  const announcements = toggleAnnouncements(db, now);
  const oAuthStates = await purgeOAuthStates(db);
  const uploads = await purgeAbandonedUploads(db, now);
  return {
    cutoff: cutoff.toISOString(),
    announcements,
    expiredBans,
    purged: { apiKeys, items, loginAttempts, oAuthStates, organizations, posts, uploads },
  };
}
