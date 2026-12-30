import { and, asc, desc, eq, isNull, ne, isNotNull, lt, notInArray } from "drizzle-orm";

import { writeAuditLog } from "#lib/server/audit.ts";
import { blocksOrganizationRemoval } from "#lib/domains/billing/service.server.ts";
import { transact, type Db, type Transaction } from "#lib/server/db/client.server.ts";
import { organization, organizationMember, subscription, team, teamMember, user } from "#lib/server/db/tables/index.ts";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "#lib/server/errors.ts";
import { createLogger } from "#lib/server/logger.ts";
import type { NotificationContent } from "#lib/domains/notifications/contract.ts";
import { createNotification } from "#lib/domains/notifications/service.server.ts";
import { getRoleLevel } from "#lib/permissions.ts";
import { uuid } from "#lib/server/uuid.ts";

import type { OrgContext } from "./access.server.ts";
import { recordTeamActivity } from "./activity.server.ts";
import type { CreateOrganizationInput, UpdateMemberRoleInput, UpdateOrganizationInput } from "./contract.ts";

export { requireOrg } from "./access.server.ts";

const logger = createLogger("orgs");
const SLUG_TAKEN = "Organization slug already exists";
const NOT_CANCELLED = "Cannot delete organization with an active subscription. Cancel the subscription first.";
const STRIPE_NOT_ENDED =
  "The subscription is cancelled, but Stripe has not ended it yet. Delete the organization after it ends.";

function generateSlug(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || `org-${uuid().slice(0, 8)}`;
}

function slugTaken(tx: Transaction, slug: string, exceptId: string): boolean {
  const row = tx
    .select({ id: organization.id })
    .from(organization)
    .where(and(eq(organization.slug, slug), isNull(organization.deletedAt), ne(organization.id, exceptId)))
    .get();
  return row !== undefined;
}

type Notice = Parameters<typeof createNotification>[1] & { metadata: NotificationContent };

export function notify(db: Db, input: Notice): void {
  createNotification(db, input).catch((error: unknown) => logger.error("Failed to send notification", { error }));
}

export function listOrganizations(db: Db, userId: string) {
  return db
    .select({
      description: organization.description,
      id: organization.id,
      name: organization.name,
      ownerId: organization.ownerId,
      role: organizationMember.role,
      slug: organization.slug,
    })
    .from(organizationMember)
    .innerJoin(organization, eq(organizationMember.organizationId, organization.id))
    .where(and(eq(organizationMember.userId, userId), isNull(organization.deletedAt)))
    .orderBy(desc(organization.createdAt))
    .all();
}

export async function createOrganization(db: Db, userId: string, input: CreateOrganizationInput) {
  const id = uuid();
  const slug = transact(db, (tx) => {
    const base = generateSlug(input.name);
    const free = slugTaken(tx, base, id) ? `${base}-${Math.random().toString(36).slice(2, 8)}` : base;
    tx.insert(organization)
      .values({ description: input.description ?? null, id, name: input.name, ownerId: userId, slug: free })
      .run();
    tx.insert(organizationMember).values({ joinedAt: new Date(), organizationId: id, role: "owner", userId }).run();
    return free;
  });
  await writeAuditLog(db, {
    action: "organization.create",
    entityId: id,
    entityType: "organization",
    metadata: { name: input.name, slug },
    userId,
  });
  return { id, name: input.name, slug };
}

export function describeOrganization({ org, membership }: OrgContext) {
  return {
    membership: { id: membership.id, joinedAt: membership.joinedAt, role: membership.role },
    organization: {
      createdAt: org.createdAt,
      description: org.description,
      id: org.id,
      name: org.name,
      ownerId: org.ownerId,
      slug: org.slug,
      updatedAt: org.updatedAt,
    },
  };
}

export async function updateOrganization(db: Db, { org, userId }: OrgContext, input: UpdateOrganizationInput) {
  const slug = generateSlug(input.name);
  transact(db, (tx) => {
    if (slug !== org.slug && slugTaken(tx, slug, org.id)) throw new ConflictError(SLUG_TAKEN);
    tx.update(organization)
      .set({ description: input.description ?? null, name: input.name, slug, updatedAt: new Date() })
      .where(eq(organization.id, org.id))
      .run();
  });
  await writeAuditLog(db, {
    action: "organization.update",
    entityId: org.id,
    entityType: "organization",
    metadata: { name: input.name, slug },
    userId,
  });
}

export async function deleteOrganization(db: Db, { org, userId }: OrgContext): Promise<void> {
  transact(db, (tx) => {
    const billed = tx
      .select({ canceledAt: subscription.canceledAt })
      .from(subscription)
      .where(and(eq(subscription.organizationId, org.id), blocksOrganizationRemoval()))
      .get();
    if (billed) throw new BadRequestError(billed.canceledAt ? STRIPE_NOT_ENDED : NOT_CANCELLED);
    tx.update(organization)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(organization.id, org.id))
      .run();
  });
  await writeAuditLog(db, {
    action: "organization.delete",
    entityId: org.id,
    entityType: "organization",
    metadata: { name: org.name },
    userId,
  });
}

export function listMembers(db: Db, { org }: OrgContext) {
  return db
    .select({
      email: user.email,
      id: organizationMember.id,
      image: user.image,
      joinedAt: organizationMember.joinedAt,
      name: user.name,
      role: organizationMember.role,
      userId: user.id,
    })
    .from(organizationMember)
    .innerJoin(user, eq(organizationMember.userId, user.id))
    .where(and(eq(organizationMember.organizationId, org.id), isNull(user.deletedAt)))
    .orderBy(asc(organizationMember.joinedAt))
    .all();
}

function memberById(db: Db | Transaction, orgId: string, memberId: string) {
  const row = db
    .select()
    .from(organizationMember)
    .where(and(eq(organizationMember.id, memberId), eq(organizationMember.organizationId, orgId)))
    .get();
  if (!row) throw new NotFoundError("Member not found");
  return row;
}

export async function changeMemberRole(
  db: Db,
  { org, membership, userId }: OrgContext,
  memberId: string,
  { role }: UpdateMemberRoleInput,
): Promise<void> {
  const target = memberById(db, org.id, memberId);
  if (target.role === "owner") {
    throw new ForbiddenError("Cannot change owner role. Use ownership transfer instead.");
  }
  if (role === "owner") {
    throw new ForbiddenError("Cannot assign owner role. Use ownership transfer instead.");
  }
  if (getRoleLevel(target.role) >= getRoleLevel(membership.role)) {
    throw new ForbiddenError("Cannot modify a member with equal or higher role");
  }
  db.update(organizationMember).set({ role }).where(eq(organizationMember.id, memberId)).run();
  await writeAuditLog(db, {
    action: "organization.member.update_role",
    entityId: memberId,
    entityType: "organization_member",
    metadata: { newRole: role, oldRole: target.role, organizationId: org.id },
    userId,
  });
  notify(db, {
    body: `Your role in "${org.name}" was changed from ${target.role} to ${role}`,
    entityId: org.id,
    entityType: "organization",
    metadata: { kind: "org_role_changed", params: { from: target.role, organization: org.name, to: role } },
    title: "Role updated",
    type: "info",
    userId: target.userId,
  });
}

interface Departure {
  orgId: string;
  memberId: string;
  userId: string;
  actorId: string;
}

function dropMember(tx: Transaction, { orgId, memberId, userId, actorId }: Departure): void {
  const teamRows = tx
    .select({ id: teamMember.id, teamId: teamMember.teamId })
    .from(teamMember)
    .innerJoin(team, eq(teamMember.teamId, team.id))
    .where(and(eq(team.organizationId, orgId), eq(teamMember.userId, userId)))
    .all();
  for (const row of teamRows) {
    tx.delete(teamMember).where(eq(teamMember.id, row.id)).run();
    recordTeamActivity(tx, {
      action: "team.member.remove",
      actorId,
      entityId: row.id,
      entityType: "team_member",
      metadata: { removedUserId: userId },
      teamId: row.teamId,
    });
  }
  tx.delete(organizationMember).where(eq(organizationMember.id, memberId)).run();
}

export async function removeMember(db: Db, { org, membership, userId }: OrgContext, memberId: string): Promise<void> {
  const target = transact(db, (tx) => {
    const row = memberById(tx, org.id, memberId);
    if (row.role === "owner") throw new ForbiddenError("Cannot remove the organization owner");
    if (row.userId === userId) {
      throw new BadRequestError("Cannot remove yourself. Leave the organization instead.");
    }
    if (getRoleLevel(row.role) >= getRoleLevel(membership.role)) {
      throw new ForbiddenError("Cannot remove a member with equal or higher role");
    }
    dropMember(tx, { orgId: org.id, memberId, userId: row.userId, actorId: userId });
    return row;
  });
  await writeAuditLog(db, {
    action: "organization.member.remove",
    entityId: memberId,
    entityType: "organization_member",
    metadata: { organizationId: org.id, removedUserId: target.userId },
    userId,
  });
  notify(db, {
    body: `You were removed from "${org.name}"`,
    entityId: org.id,
    entityType: "organization",
    metadata: { kind: "org_member_removed", params: { organization: org.name } },
    title: "Removed from organization",
    type: "warning",
    userId: target.userId,
  });
}

export async function leaveOrganization(db: Db, { org, membership, userId }: OrgContext): Promise<void> {
  if (membership.role === "owner") {
    throw new ForbiddenError("Organization owner cannot leave. Transfer ownership first.");
  }
  transact(db, (tx) => dropMember(tx, { orgId: org.id, memberId: membership.id, userId, actorId: userId }));
  await writeAuditLog(db, {
    action: "organization.member.leave",
    entityId: membership.id,
    entityType: "organization_member",
    metadata: { organizationId: org.id },
    userId,
  });
}

export async function transferOwnership(db: Db, { org, userId }: OrgContext, newOwnerId: string): Promise<void> {
  transact(db, (tx) => {
    const inOrg = (id: string) =>
      tx
        .select()
        .from(organizationMember)
        .where(and(eq(organizationMember.userId, id), eq(organizationMember.organizationId, org.id)))
        .get();
    const current = inOrg(userId);
    if (current?.role !== "owner") throw new ForbiddenError("Missing permission: org.transfer");
    const next = inOrg(newOwnerId);
    if (!next) throw new NotFoundError("Target user is not a member of this organization");
    if (next.userId === userId) throw new BadRequestError("Cannot transfer ownership to yourself");
    tx.update(organizationMember).set({ role: "admin" }).where(eq(organizationMember.id, current.id)).run();
    tx.update(organizationMember).set({ role: "owner" }).where(eq(organizationMember.id, next.id)).run();
    tx.update(organization)
      .set({ ownerId: newOwnerId, updatedAt: new Date() })
      .where(eq(organization.id, org.id))
      .run();
  });
  await writeAuditLog(db, {
    action: "organization.transfer_ownership",
    entityId: org.id,
    entityType: "organization",
    metadata: { newOwnerId, previousOwnerId: userId },
    userId,
  });
  notify(db, {
    body: `Ownership of "${org.name}" was transferred to you`,
    entityId: org.id,
    entityType: "organization",
    metadata: { kind: "org_ownership_transferred", params: { organization: org.name } },
    title: "Organization ownership transferred",
    type: "success",
    userId: newOwnerId,
  });
}

export function purgeDeletedOrganizations(db: Db, cutoff: Date): number {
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
