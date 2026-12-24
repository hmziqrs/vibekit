import { and, asc, desc, eq, isNull } from "drizzle-orm";

import { writeAuditLog } from "#lib/server/audit.ts";
import { transact, type Db, type Transaction } from "#lib/server/db/client.server.ts";
import { dbCount } from "#lib/server/db/helpers.server.ts";
import { organizationMember, team, teamActivity, teamMember, user } from "#lib/server/db/tables/index.ts";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "#lib/server/errors.ts";
import { uuid } from "#lib/server/uuid.ts";

import type { OrgContext, TeamContext } from "./access.server.ts";
import { recordTeamActivity, type TeamEvent } from "./activity.server.ts";
import type { AddTeamMemberInput, CreateTeamInput, UpdateTeamInput } from "./contract.ts";

const ACTIVITY_PAGE_SIZE = 50;

async function audit(db: Db, { teamId: _teamId, actorId, metadata, ...event }: TeamEvent): Promise<void> {
  await writeAuditLog(db, { ...event, metadata, userId: actorId });
}

async function commit(db: Db, body: (tx: Transaction) => TeamEvent): Promise<void> {
  const event = transact(db, (tx) => {
    const written = body(tx);
    recordTeamActivity(tx, written);
    return written;
  });
  await audit(db, event);
}

export function listTeams(db: Db, { org }: OrgContext) {
  return db
    .select({
      createdAt: team.createdAt,
      description: team.description,
      id: team.id,
      name: team.name,
      updatedAt: team.updatedAt,
    })
    .from(team)
    .where(and(eq(team.organizationId, org.id), isNull(team.deletedAt)))
    .orderBy(desc(team.createdAt))
    .all();
}

export async function createTeam(db: Db, { org, userId }: OrgContext, { name, description }: CreateTeamInput) {
  const id = uuid();
  await commit(db, (tx) => {
    tx.insert(team)
      .values({ description: description ?? null, id, name, organizationId: org.id })
      .run();
    tx.insert(teamMember).values({ role: "lead", teamId: id, userId }).run();
    return {
      action: "team.create",
      actorId: userId,
      entityId: id,
      entityType: "team",
      metadata: { name, organizationId: org.id },
      teamId: id,
    };
  });
  return { id, name };
}

export function describeTeam({ team: row, teamMembership }: TeamContext) {
  return {
    team: {
      createdAt: row.createdAt,
      description: row.description,
      id: row.id,
      name: row.name,
      organizationId: row.organizationId,
      updatedAt: row.updatedAt,
    },
    teamMembership: teamMembership
      ? { id: teamMembership.id, joinedAt: teamMembership.joinedAt, role: teamMembership.role }
      : null,
  };
}

export async function updateTeam(db: Db, context: TeamContext, { name, description }: UpdateTeamInput) {
  const teamId = context.team.id;
  await commit(db, (tx) => {
    tx.update(team)
      .set({ description: description ?? null, name, updatedAt: new Date() })
      .where(eq(team.id, teamId))
      .run();
    return {
      action: "team.update",
      actorId: context.userId,
      entityId: teamId,
      entityType: "team",
      metadata: { name },
      teamId,
    };
  });
}

export async function deleteTeam(db: Db, context: TeamContext): Promise<void> {
  const { id: teamId, name } = context.team;
  await commit(db, (tx) => {
    tx.update(team).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(team.id, teamId)).run();
    return {
      action: "team.delete",
      actorId: context.userId,
      entityId: teamId,
      entityType: "team",
      metadata: { name },
      teamId,
    };
  });
}

export function listTeamMembers(db: Db, context: TeamContext) {
  return db
    .select({
      email: user.email,
      id: teamMember.id,
      joinedAt: teamMember.joinedAt,
      name: user.name,
      role: teamMember.role,
      userId: user.id,
    })
    .from(teamMember)
    .innerJoin(user, eq(teamMember.userId, user.id))
    .where(and(eq(teamMember.teamId, context.team.id), isNull(user.deletedAt)))
    .orderBy(asc(teamMember.joinedAt))
    .all();
}

export async function addTeamMember(db: Db, context: TeamContext, { userId, role }: AddTeamMemberInput) {
  const teamId = context.team.id;
  const id = uuid();
  await commit(db, (tx) => {
    const inOrg = tx
      .select({ id: organizationMember.id })
      .from(organizationMember)
      .where(and(eq(organizationMember.userId, userId), eq(organizationMember.organizationId, context.org.id)))
      .get();
    if (!inOrg) throw new ForbiddenError("User is not a member of this organization");
    const inTeam = tx
      .select({ id: teamMember.id })
      .from(teamMember)
      .where(and(eq(teamMember.teamId, teamId), eq(teamMember.userId, userId)))
      .get();
    if (inTeam) throw new ConflictError("User is already a member of this team");
    tx.insert(teamMember).values({ id, role, teamId, userId }).run();
    return {
      action: "team.member.add",
      actorId: context.userId,
      entityId: id,
      entityType: "team_member",
      metadata: { teamId, teamRole: role, userId },
      teamId,
    };
  });
  return { id };
}

function teamMemberById(tx: Transaction, teamId: string, memberId: string) {
  const row = tx
    .select()
    .from(teamMember)
    .where(and(eq(teamMember.id, memberId), eq(teamMember.teamId, teamId)))
    .get();
  if (!row) throw new NotFoundError("Team member not found");
  return row;
}

export async function changeTeamMemberRole(
  db: Db,
  context: TeamContext,
  memberId: string,
  role: "lead" | "member",
): Promise<void> {
  const teamId = context.team.id;
  await commit(db, (tx) => {
    const target = teamMemberById(tx, teamId, memberId);
    tx.update(teamMember).set({ role }).where(eq(teamMember.id, memberId)).run();
    return {
      action: "team.member.update_role",
      actorId: context.userId,
      entityId: memberId,
      entityType: "team_member",
      metadata: { newRole: role, oldRole: target.role, teamId },
      teamId,
    };
  });
}

export async function removeTeamMember(db: Db, context: TeamContext, memberId: string): Promise<void> {
  const teamId = context.team.id;
  await commit(db, (tx) => {
    const target = teamMemberById(tx, teamId, memberId);
    if (target.userId === context.userId) throw new BadRequestError("Cannot remove yourself from the team");
    tx.delete(teamMember).where(eq(teamMember.id, memberId)).run();
    return {
      action: "team.member.remove",
      actorId: context.userId,
      entityId: memberId,
      entityType: "team_member",
      metadata: { removedUserId: target.userId, teamId },
      teamId,
    };
  });
}

export async function listTeamActivity(db: Db, context: TeamContext, page: number) {
  const inTeam = eq(teamActivity.teamId, context.team.id);
  const activities = db
    .select({
      action: teamActivity.action,
      actorName: user.name,
      createdAt: teamActivity.createdAt,
      entityId: teamActivity.entityId,
      entityType: teamActivity.entityType,
      id: teamActivity.id,
      metadata: teamActivity.metadata,
    })
    .from(teamActivity)
    .leftJoin(user, eq(teamActivity.actorId, user.id))
    .where(inTeam)
    .orderBy(desc(teamActivity.createdAt))
    .limit(ACTIVITY_PAGE_SIZE)
    .offset((page - 1) * ACTIVITY_PAGE_SIZE)
    .all();
  const total = await dbCount(db, teamActivity, inTeam);
  return { activities, page, totalPages: Math.ceil(total / ACTIVITY_PAGE_SIZE) };
}
