import { applyAnnouncementSchedule } from "#lib/domains/announcements/service.server.ts";
import { purgeExpiredKeys } from "#lib/domains/api-keys/service.server.ts";
import { purgeLoginAttempts } from "#lib/domains/auth/service.server.ts";
import { purgeDeletedPosts } from "#lib/domains/blog/service.server.ts";
import { purgeExpiredOAuthStates } from "#lib/domains/integrations/service.server.ts";
import { purgeDeletedItems } from "#lib/domains/items/service.server.ts";
import { purgeAbandonedUploads } from "#lib/domains/media/service.server.ts";
import { purgeDeletedOrganizations } from "#lib/domains/orgs/service.server.ts";
import { expireBans } from "#lib/domains/users/service.server.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { purgeRateLimits } from "#lib/server/http/rate-limit.server.ts";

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
    rateLimits: number;
    uploads: number;
  };
}

export async function runCleanup(db: Db, now = new Date()): Promise<CleanupResult> {
  const cutoff = new Date(now.getTime() - RETENTION_MS);
  const posts = purgeDeletedPosts(db, cutoff);
  const items = purgeDeletedItems(db, cutoff);
  const organizations = purgeDeletedOrganizations(db, cutoff);
  const expiredBans = expireBans(db, now);
  const apiKeys = purgeExpiredKeys(db, now);
  const loginAttempts = purgeLoginAttempts(db, cutoff);
  const announcements = applyAnnouncementSchedule(db, now);
  const oAuthStates = await purgeExpiredOAuthStates(db);
  const rateLimits = purgeRateLimits(db, now);
  const uploads = await purgeAbandonedUploads(db, now);
  return {
    cutoff: cutoff.toISOString(),
    announcements,
    expiredBans,
    purged: { apiKeys, items, loginAttempts, oAuthStates, organizations, posts, rateLimits, uploads },
  };
}
