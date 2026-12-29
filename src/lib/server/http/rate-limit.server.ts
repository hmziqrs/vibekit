import { lt, sql } from "drizzle-orm";

import type { Db } from "#lib/server/db/client.server.ts";
import { rateLimitLog } from "#lib/server/db/tables/gateway.ts";

interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  db: Db,
  { key, limit, windowMs }: { key: string; limit: number; windowMs: number },
): RateLimitResult {
  const now = Date.now();
  const resetAt = now + windowMs;
  const live = sql`${rateLimitLog.resetAt} > ${now}`;
  const row = db
    .insert(rateLimitLog)
    .values({ key, count: 1, resetAt })
    .onConflictDoUpdate({
      target: rateLimitLog.key,
      set: {
        count: sql`CASE WHEN ${live} THEN ${rateLimitLog.count} + 1 ELSE 1 END`,
        resetAt: sql`CASE WHEN ${live} THEN ${rateLimitLog.resetAt} ELSE ${resetAt} END`,
      },
    })
    .returning()
    .get();
  return {
    allowed: row.count <= limit,
    limit,
    remaining: Math.max(0, limit - row.count),
    retryAfterSeconds: Math.max(1, Math.ceil((row.resetAt - now) / 1000)),
  };
}

export function purgeRateLimits(db: Db, now: Date): number {
  return db
    .delete(rateLimitLog)
    .where(lt(rateLimitLog.resetAt, now.getTime()))
    .returning({ key: rateLimitLog.key })
    .all().length;
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    ...(result.allowed ? {} : { "Retry-After": String(result.retryAfterSeconds) }),
  };
}
