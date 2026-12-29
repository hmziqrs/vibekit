import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp, type RouteContext } from "#lib/server/http/define-route.server.ts";
import { validated } from "#lib/server/http/validated.server.ts";

import { requireOrg, requireTeam, requireTeamCreator } from "./access.server.ts";
import {
  addTeamMemberSchema,
  createOrganizationSchema,
  createTeamSchema,
  inviteMemberSchema,
  transferOwnershipSchema,
  updateMemberRoleSchema,
  updateOrganizationSchema,
  updateTeamMemberRoleSchema,
  updateTeamSchema,
} from "./contract.ts";
import {
  acceptInvitation,
  declineInvitation,
  inviteMember,
  listMyInvitations,
  listOrgInvitations,
  revokeInvitation,
} from "./invitations.server.ts";
import { security, userIdOf } from "./request.server.ts";
import {
  changeMemberRole,
  createOrganization,
  deleteOrganization,
  describeOrganization,
  leaveOrganization,
  listMembers,
  listOrganizations,
  removeMember,
  transferOwnership,
  updateOrganization,
} from "./service.server.ts";
import {
  addTeamMember,
  changeTeamMemberRole,
  createTeam,
  deleteTeam,
  describeTeam,
  listTeamActivity,
  listTeamMembers,
  listTeams,
  removeTeamMember,
  updateTeam,
} from "./teams.server.ts";

const ORG = "/api/orgs/:orgId";
const TEAMS = `${ORG}/teams`;
const TEAM = `${TEAMS}/:teamId`;
const HOUR_MS = 3_600_000;
const success = { success: true };

const noContent = () => new Response(null, { status: 204 });
const created = (body: unknown) => Response.json(body, { status: 201 });
const orgTarget = ({ req, params }: RouteContext) => ({ userId: userIdOf(req), orgId: params["orgId"] ?? "" });
const teamTarget = (context: RouteContext) => ({ ...orgTarget(context), teamId: context.params["teamId"] ?? "" });
const param = ({ params }: RouteContext, name: string) => params[name] ?? "";

function pageOf(value: string | undefined): number {
  const page = Number(value ?? "1");
  return Number.isSafeInteger(page * 50) && page > 0 ? page : 1;
}

function mountOrganizations(app: ApiApp, { db }: Deps): void {
  defineRoute(
    app,
    { method: "GET", path: "/api/orgs", name: "orgs.list", security: security("GET", "session") },
    ({ req }) => ({ organizations: listOrganizations(db, userIdOf(req)) }),
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/orgs",
      name: "orgs.create",
      security: security("POST", "session", ["org-create", 10]),
    },
    async ({ req, body }) =>
      created(await createOrganization(db, userIdOf(req), validated(createOrganizationSchema, body))),
  );
  defineRoute(app, { method: "GET", path: ORG, name: "orgs.get", security: security("GET", "session") }, (context) =>
    describeOrganization(requireOrg(db, orgTarget(context), "org.read")),
  );
  defineRoute(
    app,
    { method: "PATCH", path: ORG, name: "orgs.update", security: security("PATCH", "session", ["org-update", 10]) },
    async (context) => {
      const access = requireOrg(db, orgTarget(context), "org.update");
      await updateOrganization(db, access, validated(updateOrganizationSchema, context.body));
      return success;
    },
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: ORG,
      name: "orgs.delete",
      security: security("DELETE", "session", ["org-delete", 3, HOUR_MS]),
    },
    async (context) => {
      await deleteOrganization(db, requireOrg(db, orgTarget(context), "org.delete"));
      return noContent();
    },
  );
}

function mountMembers(app: ApiApp, { db }: Deps): void {
  const member = `${ORG}/members/:memberId`;
  defineRoute(
    app,
    { method: "GET", path: `${ORG}/members`, name: "orgs.members.list", security: security("GET", "session") },
    (context) => ({ members: listMembers(db, requireOrg(db, orgTarget(context), "org.members.read")) }),
  );
  defineRoute(
    app,
    {
      method: "PATCH",
      path: member,
      name: "orgs.members.role",
      security: security("PATCH", "session", ["org-member-role", 20]),
    },
    async (context) => {
      const access = requireOrg(db, orgTarget(context), "org.members.manage");
      const input = validated(updateMemberRoleSchema, context.body);
      await changeMemberRole(db, access, param(context, "memberId"), input);
      return success;
    },
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: member,
      name: "orgs.members.remove",
      security: security("DELETE", "session", ["org-member-remove", 10]),
    },
    async (context) => {
      const access = requireOrg(db, orgTarget(context), "org.members.remove");
      await removeMember(db, access, param(context, "memberId"));
      return success;
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: `${ORG}/leave`,
      name: "orgs.leave",
      security: security("POST", "session", ["org-leave", 5]),
    },
    async (context) => {
      await leaveOrganization(db, requireOrg(db, orgTarget(context), "org.leave"));
      return success;
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: `${ORG}/transfer-ownership`,
      name: "orgs.transfer",
      security: security("POST", "session", ["org-transfer", 3]),
    },
    async (context) => {
      const access = requireOrg(db, orgTarget(context), "org.transfer");
      await transferOwnership(db, access, validated(transferOwnershipSchema, context.body).newOwnerId);
      return success;
    },
  );
}

function mountOrgInvitations(app: ApiApp, deps: Deps): void {
  const { db } = deps;
  defineRoute(
    app,
    {
      method: "POST",
      path: `${ORG}/members/invite`,
      name: "orgs.invitations.create",
      security: security("POST", "session", ["org-invite", 20]),
    },
    async (context) => {
      const access = requireOrg(db, orgTarget(context), "org.members.invite");
      return created(await inviteMember(deps, access, validated(inviteMemberSchema, context.body)));
    },
  );
  defineRoute(
    app,
    {
      method: "GET",
      path: `${ORG}/invitations`,
      name: "orgs.invitations.list",
      security: security("GET", "session"),
    },
    (context) => ({
      invitations: listOrgInvitations(db, requireOrg(db, orgTarget(context), "org.members.read")),
    }),
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: `${ORG}/invitations/:invitationId`,
      name: "orgs.invitations.revoke",
      security: security("DELETE", "session", ["org-invitation-revoke", 10]),
    },
    async (context) => {
      const access = requireOrg(db, orgTarget(context), "org.members.invite");
      await revokeInvitation(db, access, param(context, "invitationId"));
      return success;
    },
  );
}

function mountMyInvitations(app: ApiApp, { db }: Deps): void {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/invitations",
      name: "invitations.list",
      security: security("GET", "session-or-key"),
    },
    ({ req }) => ({ invitations: listMyInvitations(db, userIdOf(req)) }),
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/invitations/:token/accept",
      name: "invitations.accept",
      security: security("POST", "session-or-key", ["invitation-respond", 10]),
    },
    async (context) => {
      const organizationId = await acceptInvitation(db, userIdOf(context.req), param(context, "token"));
      return { organizationId, success: true };
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/invitations/:token/decline",
      name: "invitations.decline",
      security: security("POST", "session-or-key", ["invitation-respond", 10]),
    },
    async (context) => {
      await declineInvitation(db, userIdOf(context.req), param(context, "token"));
      return success;
    },
  );
}

function mountTeams(app: ApiApp, { db }: Deps): void {
  defineRoute(
    app,
    { method: "GET", path: TEAMS, name: "orgs.teams.list", security: security("GET", "session") },
    (context) => ({ teams: listTeams(db, requireOrg(db, orgTarget(context), "org.read")) }),
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: TEAMS,
      name: "orgs.teams.create",
      security: security("POST", "session", ["team-mutate", 20]),
    },
    async (context) => {
      const access = requireTeamCreator(db, orgTarget(context));
      return created(await createTeam(db, access, validated(createTeamSchema, context.body)));
    },
  );
  defineRoute(
    app,
    { method: "GET", path: TEAM, name: "orgs.teams.get", security: security("GET", "session") },
    (context) => describeTeam(requireTeam(db, teamTarget(context), "team.read")),
  );
  defineRoute(
    app,
    {
      method: "PATCH",
      path: TEAM,
      name: "orgs.teams.update",
      security: security("PATCH", "session", ["team-mutate", 20]),
    },
    async (context) => {
      const access = requireTeam(db, teamTarget(context), "team.update");
      await updateTeam(db, access, validated(updateTeamSchema, context.body));
      return success;
    },
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: TEAM,
      name: "orgs.teams.delete",
      security: security("DELETE", "session", ["team-mutate", 20]),
    },
    async (context) => {
      await deleteTeam(db, requireTeam(db, teamTarget(context), "team.delete"));
      return noContent();
    },
  );
  defineRoute(
    app,
    { method: "GET", path: `${TEAM}/activity`, name: "orgs.teams.activity", security: security("GET", "session") },
    (context) => {
      const access = requireTeam(db, teamTarget(context), "team.read");
      return listTeamActivity(db, access, pageOf(context.query["page"]));
    },
  );
}

function mountTeamMembers(app: ApiApp, { db }: Deps): void {
  const members = `${TEAM}/members`;
  const member = `${members}/:memberId`;
  defineRoute(
    app,
    { method: "GET", path: members, name: "orgs.teams.members.list", security: security("GET", "session") },
    (context) => ({ members: listTeamMembers(db, requireTeam(db, teamTarget(context), "team.members.read")) }),
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: members,
      name: "orgs.teams.members.add",
      security: security("POST", "session", ["team-mutate", 20]),
    },
    async (context) => {
      const access = requireTeam(db, teamTarget(context), "team.members.add");
      return created(await addTeamMember(db, access, validated(addTeamMemberSchema, context.body)));
    },
  );
  defineRoute(
    app,
    {
      method: "PATCH",
      path: member,
      name: "orgs.teams.members.role",
      security: security("PATCH", "session", ["team-mutate", 20]),
    },
    async (context) => {
      const access = requireTeam(db, teamTarget(context), "team.members.manage");
      const { role } = validated(updateTeamMemberRoleSchema, context.body);
      await changeTeamMemberRole(db, access, param(context, "memberId"), role);
      return success;
    },
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: member,
      name: "orgs.teams.members.remove",
      security: security("DELETE", "session", ["team-mutate", 20]),
    },
    async (context) => {
      const access = requireTeam(db, teamTarget(context), "team.members.manage");
      await removeTeamMember(db, access, param(context, "memberId"));
      return success;
    },
  );
}

export function mount(app: ApiApp, deps: Deps): ApiApp {
  mountOrganizations(app, deps);
  mountMembers(app, deps);
  mountOrgInvitations(app, deps);
  mountMyInvitations(app, deps);
  mountTeams(app, deps);
  mountTeamMembers(app, deps);
  return app;
}
