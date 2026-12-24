import { and, desc, eq, gte, isNull } from "drizzle-orm";

import type { UserStats } from "#lib/domains/dashboard/contract.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { dbCount } from "#lib/server/db/helpers.server.ts";
import { auditLog, blogPost, item, user } from "#lib/server/db/tables/index.ts";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const RECENT_AUDIT_ROWS = 10;

const weekAgo = () => new Date(Date.now() - WEEK_MS);

export async function userStats(db: Db, userId: string): Promise<UserStats> {
  const owned = and(eq(item.userId, userId), isNull(item.deletedAt));
  const [activeItems, totalItems, itemsThisWeek] = await Promise.all([
    dbCount(db, item, and(owned, eq(item.status, "active"))),
    dbCount(db, item, owned),
    dbCount(db, item, and(owned, gte(item.createdAt, weekAgo()))),
  ]);
  return { activeItems, itemsThisWeek, totalItems };
}

async function userCounts(db: Db) {
  const present = isNull(user.deletedAt);
  const [total, active, suspended, newThisWeek] = await Promise.all([
    dbCount(db, user, present),
    dbCount(db, user, and(present, eq(user.status, "active"))),
    dbCount(db, user, and(present, eq(user.status, "suspended"))),
    dbCount(db, user, and(present, gte(user.createdAt, weekAgo()))),
  ]);
  return { active, newThisWeek, suspended, total };
}

function recentAudit(db: Db) {
  const rows = db
    .select({
      action: auditLog.action,
      createdAt: auditLog.createdAt,
      entityId: auditLog.entityId,
      entityType: auditLog.entityType,
      id: auditLog.id,
      metadata: auditLog.metadata,
      userName: user.name,
    })
    .from(auditLog)
    .leftJoin(user, eq(auditLog.userId, user.id))
    .orderBy(desc(auditLog.createdAt))
    .limit(RECENT_AUDIT_ROWS)
    .all();
  return rows.map((row) => ({ ...row, userName: row.userName ?? "Unknown" }));
}

export async function adminStats(db: Db) {
  const [users, posts, published, draft, totalItems, activeItems] = await Promise.all([
    userCounts(db),
    dbCount(db, blogPost),
    dbCount(db, blogPost, eq(blogPost.status, "published")),
    dbCount(db, blogPost, eq(blogPost.status, "draft")),
    dbCount(db, item, isNull(item.deletedAt)),
    dbCount(db, item, and(eq(item.status, "active"), isNull(item.deletedAt))),
  ]);
  return {
    audit: recentAudit(db),
    items: { active: activeItems, total: totalItems },
    posts: { draft, published, total: posts },
    users,
  };
}
