import { formatDate } from "@hmziqrs/brand-core/i18n/format";
import { and, desc, eq, gt, gte, isNull, sql, type SQL } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";

import { writeAuditLog } from "#lib/server/audit.ts";
import { transact, type Db, type Transaction } from "#lib/server/db/client.server.ts";
import { organization, organizationInvitation, organizationMember, user } from "#lib/server/db/tables/index.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { createEmailService } from "#lib/server/email/index.ts";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "#lib/server/errors.ts";
import { createLogger } from "#lib/server/logger.ts";
import { uuid } from "#lib/server/uuid.ts";

import type { OrgContext } from "./access.server.ts";
import { INVITATION_TTL_MS, type InviteMemberInput } from "./contract.ts";
import { notify } from "./service.server.ts";

const logger = createLogger("orgs");
const PENDING_EXISTS = "An active invitation already exists for this email";
const ALREADY_MEMBER = "You are already a member of this organization";

type Invitation = typeof organizationInvitation.$inferSelect;

const sameEmail = (column: AnySQLiteColumn, email: string): SQL => sql`lower(${column}) = ${email.toLowerCase()}`;

function accountOf(db: Db, userId: string) {
  const row = db.select({ email: user.email, name: user.name }).from(user).where(eq(user.id, userId)).get();
  if (!row) throw new NotFoundError();
  return row;
}

interface NewInvitation extends InviteMemberInput {
  id: string;
  token: string;
  expiresAt: Date;
  organizationId: string;
  invitedBy: string;
}

function storeInvitation(tx: Transaction, invitation: NewInvitation): void {
  const { organizationId, email } = invitation;
  const member = tx
    .select({ id: organizationMember.id })
    .from(organizationMember)
    .innerJoin(user, eq(organizationMember.userId, user.id))
    .where(
      and(eq(organizationMember.organizationId, organizationId), sameEmail(user.email, email), isNull(user.deletedAt)),
    )
    .get();
  if (member) throw new ConflictError("User is already a member of this organization");
  const unanswered = and(
    eq(organizationInvitation.organizationId, organizationId),
    sameEmail(organizationInvitation.email, email),
    isNull(organizationInvitation.acceptedAt),
  );
  const pending = tx
    .select({ id: organizationInvitation.id })
    .from(organizationInvitation)
    .where(and(unanswered, gt(organizationInvitation.expiresAt, new Date())))
    .get();
  if (pending) throw new ConflictError(PENDING_EXISTS);
  tx.delete(organizationInvitation).where(unanswered).run();
  tx.insert(organizationInvitation).values(invitation).run();
}

export async function inviteMember(deps: Deps, { org, userId }: OrgContext, input: InviteMemberInput) {
  const { db, env } = deps;
  const inviter = accountOf(db, userId);
  const id = uuid();
  const token = uuid();
  const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
  transact(db, (tx) =>
    storeInvitation(tx, { ...input, id, token, expiresAt, organizationId: org.id, invitedBy: userId }),
  );
  await writeAuditLog(db, {
    action: "organization.invite",
    entityId: id,
    entityType: "organization_invitation",
    metadata: { email: input.email, organizationId: org.id, role: input.role },
    userId,
  });
  try {
    await createEmailService(deps.email, env.origin).sendTeamInvite(input.email, {
      expiresAt: formatDate(expiresAt, "en"),
      inviteUrl: new URL("/app/invitations", env.origin).href,
      inviterName: inviter.name,
      organizationName: org.name,
      role: input.role,
    });
  } catch (error) {
    logger.error("Failed to queue invitation email", { error });
  }
  return { expiresAt, invitationUrl: `/app/invitations/${token}` };
}

export function listOrgInvitations(db: Db, { org }: OrgContext) {
  return db
    .select({
      createdAt: organizationInvitation.createdAt,
      email: organizationInvitation.email,
      expiresAt: organizationInvitation.expiresAt,
      id: organizationInvitation.id,
      role: organizationInvitation.role,
    })
    .from(organizationInvitation)
    .where(
      and(
        eq(organizationInvitation.organizationId, org.id),
        isNull(organizationInvitation.acceptedAt),
        gte(organizationInvitation.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(organizationInvitation.createdAt))
    .all();
}

export async function revokeInvitation(db: Db, { org, userId }: OrgContext, invitationId: string): Promise<void> {
  const target = and(eq(organizationInvitation.id, invitationId), eq(organizationInvitation.organizationId, org.id));
  const removed = db
    .delete(organizationInvitation)
    .where(and(target, isNull(organizationInvitation.acceptedAt)))
    .returning({ email: organizationInvitation.email })
    .get();
  if (!removed) {
    const answered = db.select({ id: organizationInvitation.id }).from(organizationInvitation).where(target).get();
    if (answered) throw new ConflictError("Invitation already accepted");
    throw new NotFoundError("Invitation not found");
  }
  await writeAuditLog(db, {
    action: "organization.invitation.revoke",
    entityId: invitationId,
    entityType: "organization_invitation",
    metadata: { email: removed.email, organizationId: org.id },
    userId,
  });
}

export function listMyInvitations(db: Db, userId: string) {
  const { email } = accountOf(db, userId);
  return db
    .select({
      createdAt: organizationInvitation.createdAt,
      email: organizationInvitation.email,
      expiresAt: organizationInvitation.expiresAt,
      id: organizationInvitation.id,
      organizationId: organizationInvitation.organizationId,
      organizationName: organization.name,
      organizationSlug: organization.slug,
      role: organizationInvitation.role,
      token: organizationInvitation.token,
    })
    .from(organizationInvitation)
    .innerJoin(organization, eq(organizationInvitation.organizationId, organization.id))
    .where(
      and(
        sameEmail(organizationInvitation.email, email),
        isNull(organizationInvitation.acceptedAt),
        gt(organizationInvitation.expiresAt, new Date()),
        isNull(organization.deletedAt),
      ),
    )
    .orderBy(desc(organizationInvitation.createdAt))
    .all();
}

function invitationByToken(tx: Transaction, token: string): Invitation {
  const row = tx.select().from(organizationInvitation).where(eq(organizationInvitation.token, token)).get();
  if (!row) throw new NotFoundError("Invitation not found");
  return row;
}

function assertAddressee(invitation: Invitation, email: string): void {
  if (invitation.email.toLowerCase() !== email.toLowerCase()) {
    throw new ForbiddenError("This invitation is not for your email address");
  }
}

function claimInvitation(tx: Transaction, token: string, userId: string, email: string) {
  const invitation = invitationByToken(tx, token);
  const org = tx
    .select({ deletedAt: organization.deletedAt, name: organization.name })
    .from(organization)
    .where(eq(organization.id, invitation.organizationId))
    .get();
  if (!org || org.deletedAt) throw new BadRequestError("This organization no longer exists");
  if (invitation.acceptedAt) throw new ConflictError("Invitation already accepted");
  if (invitation.expiresAt < new Date()) throw new BadRequestError("Invitation has expired");
  assertAddressee(invitation, email);
  const member = tx
    .select({ id: organizationMember.id })
    .from(organizationMember)
    .where(and(eq(organizationMember.organizationId, invitation.organizationId), eq(organizationMember.userId, userId)))
    .get();
  if (member) throw new ConflictError(ALREADY_MEMBER);
  tx.insert(organizationMember)
    .values({ joinedAt: new Date(), organizationId: invitation.organizationId, role: invitation.role, userId })
    .run();
  tx.update(organizationInvitation)
    .set({ acceptedAt: new Date() })
    .where(eq(organizationInvitation.id, invitation.id))
    .run();
  return { invitation, orgName: org.name };
}

export async function acceptInvitation(db: Db, userId: string, token: string) {
  const account = accountOf(db, userId);
  const { invitation, orgName } = transact(db, (tx) => claimInvitation(tx, token, userId, account.email));
  const { organizationId, role } = invitation;
  await writeAuditLog(db, {
    action: "organization.accept_invitation",
    entityId: invitation.id,
    entityType: "organization_invitation",
    metadata: { organizationId, role },
    userId,
  });
  notify(db, {
    body: `${account.name} accepted your invitation to join "${orgName}"`,
    entityId: organizationId,
    entityType: "organization",
    metadata: { kind: "org_invitation_accepted", params: { name: account.name, organization: orgName } },
    title: "Invitation accepted",
    type: "success",
    userId: invitation.invitedBy,
  });
  return organizationId;
}

export async function declineInvitation(db: Db, userId: string, token: string): Promise<void> {
  const { email } = accountOf(db, userId);
  const invitation = transact(db, (tx) => {
    const row = invitationByToken(tx, token);
    if (row.acceptedAt) throw new ConflictError("Invitation already accepted");
    assertAddressee(row, email);
    tx.delete(organizationInvitation).where(eq(organizationInvitation.id, row.id)).run();
    return row;
  });
  await writeAuditLog(db, {
    action: "organization.decline_invitation",
    entityId: invitation.id,
    entityType: "organization_invitation",
    metadata: { email: invitation.email, organizationId: invitation.organizationId, role: invitation.role },
    userId,
  });
}
