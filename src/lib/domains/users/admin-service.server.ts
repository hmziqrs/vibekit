import { formatDate } from "@hmziqrs/brand-core/i18n/format";
import { and, desc, eq, isNull, or } from "drizzle-orm";

import { ADMIN_SUSPENSION_REASON, type UpdateUserInput } from "#lib/domains/users/contract.ts";
import { writeAuditLog } from "#lib/server/audit.ts";
import { transact, type Db } from "#lib/server/db/client.server.ts";
import { dbCount } from "#lib/server/db/helpers.server.ts";
import { auditLog, item, organizationMember, user } from "#lib/server/db/tables/index.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { createEmailService } from "#lib/server/email/index.ts";
import { BadRequestError, NotFoundError } from "#lib/server/errors.ts";
import { likeContains } from "#lib/server/escape-like.ts";

import { revokeAccess } from "./revoke-access.server.ts";
import { deindexAccount, indexAccount } from "./search.server.ts";

const publicColumns = {
  createdAt: user.createdAt,
  displayName: user.displayName,
  email: user.email,
  emailVerified: user.emailVerified,
  id: user.id,
  image: user.image,
  lastLoginAt: user.lastLoginAt,
  name: user.name,
  role: user.role,
  status: user.status,
  updatedAt: user.updatedAt,
};

export interface UserListFilter {
  status?: string | undefined;
  search?: string | undefined;
  limit: number;
  offset: number;
}

export async function listUsers(db: Db, { status, search, limit, offset }: UserListFilter) {
  const conditions = [isNull(user.deletedAt)];
  if (status === "active" || status === "suspended") conditions.push(eq(user.status, status));
  const matches = search
    ? or(likeContains(user.email, search), likeContains(user.displayName, search), likeContains(user.name, search))
    : undefined;
  const where = and(...conditions, matches);
  const total = await dbCount(db, user, where);
  const users = db
    .select(publicColumns)
    .from(user)
    .where(where)
    .orderBy(desc(user.createdAt))
    .limit(limit)
    .offset(offset)
    .all();
  return { total, users };
}

function findLiveUser(db: Db, userId: string) {
  const found = db
    .select()
    .from(user)
    .where(and(eq(user.id, userId), isNull(user.deletedAt)))
    .get();
  if (!found) throw new NotFoundError("User not found");
  return found;
}

export async function userDetail(db: Db, userId: string) {
  const target = db
    .select(publicColumns)
    .from(user)
    .where(and(eq(user.id, userId), isNull(user.deletedAt)))
    .get();
  if (!target) throw new NotFoundError("User not found");
  const items = await dbCount(db, item, eq(item.userId, userId));
  const organizations = await dbCount(db, organizationMember, eq(organizationMember.userId, userId));
  const audit = db
    .select({
      action: auditLog.action,
      createdAt: auditLog.createdAt,
      entityId: auditLog.entityId,
      entityType: auditLog.entityType,
      id: auditLog.id,
      metadata: auditLog.metadata,
    })
    .from(auditLog)
    .where(eq(auditLog.userId, userId))
    .orderBy(desc(auditLog.createdAt))
    .limit(10)
    .all();
  return { audit, items, organizations, user: target };
}

type ExistingUser = typeof user.$inferSelect;

function planUpdate(existing: ExistingUser, input: UpdateUserInput) {
  const updates: Partial<typeof user.$inferInsert> = {};
  const metadata: Record<string, string | null> = {};
  if (input.role !== undefined && input.role !== existing.role) {
    updates.role = input.role;
    Object.assign(metadata, { oldRole: existing.role, newRole: input.role });
  }
  if (input.status !== undefined && input.status !== existing.status) {
    updates.status = input.status;
    updates.banExpiresAt = null;
    updates.banReason = input.status === "suspended" ? ADMIN_SUSPENSION_REASON : null;
    Object.assign(metadata, { oldStatus: existing.status, newStatus: input.status });
  }
  if (input.displayName !== undefined) {
    updates.displayName = input.displayName;
    Object.assign(metadata, { oldDisplayName: existing.displayName, newDisplayName: input.displayName });
  }
  return { updates, metadata };
}

function mail(deps: Deps) {
  return createEmailService(deps.email, deps.env.origin);
}

export interface AdminAction {
  actorId: string;
  targetId: string;
}

export async function updateUser(deps: Deps, { actorId, targetId }: AdminAction, input: UpdateUserInput) {
  const { db, env } = deps;
  const existing = findLiveUser(db, targetId);
  if (targetId === actorId && (input.role !== undefined || input.status !== undefined)) {
    throw new BadRequestError("Cannot modify your own role or status");
  }
  const { updates, metadata } = planUpdate(existing, input);
  if (Object.keys(updates).length === 0) throw new BadRequestError("No changes provided");
  const suspended = updates.status === "suspended";
  const updated = transact(db, (tx) => {
    const row = tx
      .update(user)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(user.id, targetId))
      .returning(publicColumns)
      .get();
    if (suspended) revokeAccess(tx, targetId);
    return row;
  });
  if (!updated) throw new NotFoundError();
  await writeAuditLog(db, {
    action: "user.update",
    entityId: targetId,
    entityType: "user",
    metadata,
    userId: actorId,
  });
  if (suspended) {
    await mail(deps).sendAccountSuspended(existing.email, {
      appealUrl: new URL("/appeal", env.origin).href,
      reason: ADMIN_SUSPENSION_REASON,
      userName: existing.name,
    });
  }
  await indexAccount(db, targetId);
  return { user: updated };
}

export async function banUser(
  deps: Deps,
  { actorId, targetId }: AdminAction,
  { reason, durationDays }: { reason: string; durationDays?: number | undefined },
): Promise<void> {
  const { db, env } = deps;
  const target = findLiveUser(db, targetId);
  if (target.id === actorId) throw new BadRequestError("Cannot ban yourself");
  if (target.status === "suspended") throw new BadRequestError("User is already suspended");
  const banExpiresAt = durationDays ? new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000) : null;
  transact(db, (tx) => {
    tx.update(user).set({ banExpiresAt, banReason: reason, status: "suspended" }).where(eq(user.id, targetId)).run();
    revokeAccess(tx, targetId);
  });
  await writeAuditLog(db, {
    action: "user.ban",
    entityId: targetId,
    entityType: "user",
    metadata: {
      banExpiresAt: banExpiresAt?.toISOString() ?? null,
      durationDays: durationDays ?? null,
      reason,
      targetEmail: target.email,
      targetName: target.name,
    },
    userId: actorId,
  });
  await mail(deps).sendAccountSuspended(target.email, {
    appealUrl: new URL("/appeal", env.origin).href,
    ...(banExpiresAt ? { expiresAt: formatDate(banExpiresAt, "en") } : {}),
    reason,
    userName: target.name,
  });
}

export async function unbanUser(db: Db, { actorId, targetId }: AdminAction): Promise<void> {
  const target = findLiveUser(db, targetId);
  if (target.status !== "suspended") throw new BadRequestError("User is not suspended");
  db.update(user).set({ banExpiresAt: null, banReason: null, status: "active" }).where(eq(user.id, targetId)).run();
  await writeAuditLog(db, {
    action: "user.unban",
    entityId: targetId,
    entityType: "user",
    metadata: { targetEmail: target.email, targetName: target.name },
    userId: actorId,
  });
}

export async function deleteUser(db: Db, { actorId, targetId }: AdminAction): Promise<void> {
  if (targetId === actorId) throw new BadRequestError("Cannot delete yourself");
  const existing = findLiveUser(db, targetId);
  transact(db, (tx) => {
    tx.update(user).set({ deletedAt: new Date() }).where(eq(user.id, targetId)).run();
    revokeAccess(tx, targetId);
  });
  await deindexAccount(db, targetId);
  await writeAuditLog(db, {
    action: "user.delete",
    entityId: targetId,
    entityType: "user",
    metadata: { deletedUserEmail: existing.email, deletedUserName: existing.name },
    userId: actorId,
  });
}
