import { afterAll, describe, expect, it } from "bun:test";

import { requireOrg, requireTeam } from "#lib/domains/orgs/access.server.ts";
import { organization, organizationMember, team, teamMember, user } from "#lib/server/db/tables/index.ts";
import { ForbiddenError, NotFoundError } from "#lib/server/errors.ts";
import type { OrgRole, TeamRole } from "#lib/server/permissions.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const temporary = temporaryDatabase();
afterAll(temporary.remove);
const { db } = temporary;

const person = (id: string) =>
  db
    .insert(user)
    .values({ id, name: id, email: `${id}@example.test` })
    .run();

person("stranger");
for (const id of ["owner", "admin", "member", "viewer", "lead", "teammate"]) person(id);
for (const id of ["org-1", "org-other"]) {
  db.insert(organization).values({ id, name: id, slug: id, ownerId: "owner" }).run();
}
const members: [string, OrgRole][] = [
  ["owner", "owner"],
  ["admin", "admin"],
  ["member", "member"],
  ["viewer", "viewer"],
  ["lead", "member"],
  ["teammate", "member"],
];
for (const [userId, role] of members) {
  db.insert(organizationMember).values({ organizationId: "org-1", userId, role }).run();
}
db.insert(team).values({ id: "team-1", organizationId: "org-1", name: "Engineering" }).run();
db.insert(team).values({ id: "team-other", organizationId: "org-other", name: "Elsewhere" }).run();
const teamRoles: [string, TeamRole][] = [
  ["lead", "lead"],
  ["teammate", "member"],
];
for (const [userId, role] of teamRoles) db.insert(teamMember).values({ teamId: "team-1", userId, role }).run();

const inOrg = (userId: string, orgId = "org-1") => ({ userId, orgId });
const inTeam = (userId: string, teamId = "team-1") => ({ userId, orgId: "org-1", teamId });

describe("organization membership", () => {
  it("returns the organization and the membership of a member", () => {
    const context = requireOrg(db, inOrg("member"), "org.read");
    expect(context.org.id).toBe("org-1");
    expect(context.membership).toMatchObject({ userId: "member", role: "member" });
  });

  it("answers not found for an unknown organization", () => {
    expect(() => requireOrg(db, inOrg("member", "nope"), "org.read")).toThrow(NotFoundError);
  });

  it("refuses a user who is not a member", () => {
    expect(() => requireOrg(db, inOrg("stranger"), "org.read")).toThrow(ForbiddenError);
  });

  it.each(["owner", "admin"])("lets the %s update settings", (userId) => {
    expect(() => requireOrg(db, inOrg(userId), "org.settings.update")).not.toThrow();
  });

  it.each(["member", "viewer"])("refuses settings updates from a %s", (userId) => {
    expect(() => requireOrg(db, inOrg(userId), "org.settings.update")).toThrow(ForbiddenError);
  });

  it("keeps deleting for the owner and names the missing permission", () => {
    expect(() => requireOrg(db, inOrg("owner"), "org.delete")).not.toThrow();
    for (const userId of ["admin", "member", "viewer"]) {
      expect(() => requireOrg(db, inOrg(userId), "org.delete")).toThrow("org.delete");
    }
  });
});

describe("team membership", () => {
  it("returns the team and the team membership", () => {
    const context = requireTeam(db, inTeam("lead"), "team.read");
    expect(context.team.name).toBe("Engineering");
    expect(context.teamMembership).toMatchObject({ role: "lead" });
  });

  it("answers not found for an unknown team", () => {
    expect(() => requireTeam(db, inTeam("member", "nonexistent"), "team.read")).toThrow(NotFoundError);
  });

  it("refuses a team of another organization", () => {
    expect(() => requireTeam(db, inTeam("owner", "team-other"), "team.read")).toThrow(ForbiddenError);
  });

  it("has a null team membership for an organization member outside the team", () => {
    expect(requireTeam(db, inTeam("member"), "team.read").teamMembership).toBeNull();
  });

  it("lets the organization owner and admin act on any team", () => {
    expect(() => requireTeam(db, inTeam("owner"), "team.delete")).not.toThrow();
    expect(() => requireTeam(db, inTeam("admin"), "team.update")).not.toThrow();
  });

  it("lets a team lead change team settings", () => {
    expect(() => requireTeam(db, inTeam("lead"), "team.settings.update")).not.toThrow();
  });

  it.each(["teammate", "viewer"])("refuses team updates from the %s", (userId) => {
    expect(() => requireTeam(db, inTeam(userId), "team.update")).toThrow(ForbiddenError);
  });
});
