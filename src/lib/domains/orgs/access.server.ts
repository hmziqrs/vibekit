import { and, eq, isNull } from "drizzle-orm";

import type { Db } from "#lib/server/db/client.server.ts";
import { organization, organizationMember, team, teamMember } from "#lib/server/db/tables/index.ts";
import { ForbiddenError, NotFoundError } from "#lib/server/errors.ts";
import { hasPermission, hasTeamPermission, type OrgAction, type TeamAction } from "#lib/server/permissions.ts";

export type Organization = typeof organization.$inferSelect;
export type Membership = typeof organizationMember.$inferSelect;
export type Team = typeof team.$inferSelect;

export interface OrgContext {
  userId: string;
  org: Organization;
  membership: Membership;
}

export interface TeamContext extends OrgContext {
  team: Team;
  teamMembership: typeof teamMember.$inferSelect | null;
}

export interface OrgTarget {
  userId: string;
  orgId: string;
}

function memberOf(db: Db, { userId, orgId }: OrgTarget): OrgContext {
  const org = db
    .select()
    .from(organization)
    .where(and(eq(organization.id, orgId), isNull(organization.deletedAt)))
    .get();
  if (!org) throw new NotFoundError();
  const membership = db
    .select()
    .from(organizationMember)
    .where(and(eq(organizationMember.organizationId, orgId), eq(organizationMember.userId, userId)))
    .get();
  if (!membership) throw new ForbiddenError("Not a member of this organization");
  return { userId, org, membership };
}

export function requireOrg(db: Db, target: OrgTarget, action: OrgAction): OrgContext {
  const context = memberOf(db, target);
  if (!hasPermission(context.membership.role, action)) throw new ForbiddenError(`Missing permission: ${action}`);
  return context;
}

function assertTeamPermission({ membership }: OrgContext, role: "lead" | "member" | null, action: TeamAction): void {
  if (!hasTeamPermission(membership.role, role, action)) throw new ForbiddenError(`Missing permission: ${action}`);
}

export function requireTeamCreator(db: Db, target: OrgTarget): OrgContext {
  const context = memberOf(db, target);
  assertTeamPermission(context, null, "team.create");
  return context;
}

export function requireTeam(db: Db, target: OrgTarget & { teamId: string }, action: TeamAction): TeamContext {
  const context = memberOf(db, target);
  const row = db
    .select()
    .from(team)
    .where(and(eq(team.id, target.teamId), isNull(team.deletedAt)))
    .get();
  if (!row) throw new NotFoundError();
  if (row.organizationId !== context.org.id) throw new ForbiddenError("Team does not belong to this organization");
  const teamMembership = db
    .select()
    .from(teamMember)
    .where(and(eq(teamMember.teamId, row.id), eq(teamMember.userId, target.userId)))
    .get();
  assertTeamPermission(context, teamMembership?.role ?? null, action);
  return { ...context, team: row, teamMembership: teamMembership ?? null };
}
