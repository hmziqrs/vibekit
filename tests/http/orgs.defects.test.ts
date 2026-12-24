import { deps, ORIGIN } from "#root/tests/http/gateway-harness.ts";
import { call, createOrg, createTeam, invite, join, memberIdOf, person } from "#root/tests/http/orgs-client.ts";
import { describe, expect, it } from "bun:test";
import { and, eq } from "drizzle-orm";

import {
  auditLog,
  job,
  organization,
  organizationInvitation,
  organizationMember,
  teamMember,
} from "#lib/server/db/tables/index.ts";

const actionsOn = (entityId: string) =>
  deps.db
    .select()
    .from(auditLog)
    .where(eq(auditLog.entityId, entityId))
    .all()
    .map((row) => row.action);

const invitationFor = (organizationId: string) =>
  deps.db.select().from(organizationInvitation).where(eq(organizationInvitation.organizationId, organizationId)).get();

describe("organization defects", () => {
  it("c:B02 invite answers 201 without a Workers execution context", async () => {
    const owner = person();
    const { id } = await createOrg(owner);
    expect((await invite(owner, id, person().email)).status).toBe(201);
  });

  it("c:B03 accept and ownership transfer work on bun:sqlite", async () => {
    const owner = person();
    const { id } = await createOrg(owner);
    const guest = await join(owner, id);
    const moved = await call(owner, "POST", `/api/orgs/${id}/transfer-ownership`, { newOwnerId: guest.id });
    expect(moved.status).toBe(200);
    const roles = deps.db
      .select()
      .from(organizationMember)
      .where(eq(organizationMember.organizationId, id))
      .all()
      .map((row) => `${row.userId === guest.id ? "guest" : "owner"}:${row.role}`);
    expect(roles.toSorted()).toEqual(["guest:owner", "owner:admin"]);
  });

  it("c:B12 the invitation mail links to the configured origin", async () => {
    const owner = person();
    const { id } = await createOrg(owner);
    const guest = person();
    await invite(owner, id, guest.email);
    const mail = deps.db
      .select()
      .from(job)
      .all()
      .map((row) => JSON.stringify(row))
      .find((row) => row.includes(guest.email));
    expect(mail).toContain(`${ORIGIN}/app/invitations`);
    expect(mail).not.toContain("{{APP_URL}}");
  });

  it("c:B13 invitation addresses ignore case", async () => {
    const owner = person();
    const { id } = await createOrg(owner);
    const guest = person();
    const { status, token } = await invite(owner, id, guest.email.toUpperCase());
    expect(status).toBe(201);
    expect(invitationFor(id)?.email).toBe(guest.email);
    expect((await invite(owner, id, guest.email)).status).toBe(409);
    const mine = (await (await call(guest, "GET", "/api/invitations")).json()) as { invitations: unknown[] };
    expect(mine.invitations).toHaveLength(1);
    expect((await call(guest, "POST", `/api/invitations/${token}/accept`)).status).toBe(200);
  });

  it("c:B14 a declined invitation is recorded as declined, not accepted", async () => {
    const owner = person();
    const { id } = await createOrg(owner);
    const guest = person();
    const { token } = await invite(owner, id, guest.email);
    const invitationId = invitationFor(id)?.id ?? "";
    expect((await call(guest, "POST", `/api/invitations/${token}/decline`)).status).toBe(200);
    expect(invitationFor(id)).toBeUndefined();
    expect(actionsOn(invitationId)).toEqual(["organization.invite", "organization.decline_invitation"]);
    expect((await call(guest, "POST", `/api/invitations/${token}/accept`)).status).toBe(404);
    expect((await invite(owner, id, guest.email)).status).toBe(201);
  });

  it("c:B13 an expired invitation does not block a new one", async () => {
    const owner = person();
    const { id } = await createOrg(owner);
    const guest = person();
    await invite(owner, id, guest.email);
    deps.db
      .update(organizationInvitation)
      .set({ expiresAt: new Date(0) })
      .where(eq(organizationInvitation.organizationId, id))
      .run();
    expect((await invite(owner, id, guest.email)).status).toBe(201);
  });

  it("c:B15 team changes show in the activity feed", async () => {
    const owner = person();
    const { id } = await createOrg(owner);
    const member = await join(owner, id);
    const base = `/api/orgs/${id}/teams/${await createTeam(owner, id)}`;
    await call(owner, "POST", `${base}/members`, { userId: member.id });
    const feed = (await (await call(owner, "GET", `${base}/activity`)).json()) as {
      activities: { action: string; actorName: string }[];
      totalPages: number;
    };
    expect(feed.activities.map((entry) => entry.action).toSorted()).toEqual(["team.create", "team.member.add"]);
    expect(feed.activities[0]?.actorName).toBe("Test User");
    expect(feed.totalPages).toBe(1);
  });

  it("c:B21 two live organizations never share a slug", async () => {
    const first = await createOrg(person(), "Same Slug");
    const second = await createOrg(person(), "Same Slug");
    expect(first.slug).toBe("same-slug");
    expect(second.slug).toStartWith("same-slug-");
    const duplicate = () =>
      deps.db.insert(organization).values({ name: "Raw", slug: "same-slug", ownerId: person().id }).run();
    expect(duplicate).toThrow();
  });

  it("c:B22 leaving or being removed drops team membership", async () => {
    const owner = person();
    const { id } = await createOrg(owner);
    const leaver = await join(owner, id);
    const removed = await join(owner, id);
    const teamId = await createTeam(owner, id);
    const members = `/api/orgs/${id}/teams/${teamId}/members`;
    await call(owner, "POST", members, { userId: leaver.id, role: "lead" });
    await call(owner, "POST", members, { userId: removed.id, role: "lead" });
    expect((await call(leaver, "POST", `/api/orgs/${id}/leave`)).status).toBe(200);
    const row = await memberIdOf(owner, id, removed.id);
    expect((await call(owner, "DELETE", `/api/orgs/${id}/members/${row}`)).status).toBe(200);
    for (const userId of [leaver.id, removed.id]) {
      const left = deps.db
        .select()
        .from(teamMember)
        .where(and(eq(teamMember.teamId, teamId), eq(teamMember.userId, userId)))
        .all();
      expect(left).toEqual([]);
    }
  });

  it.each(["PATCH", "DELETE"])("c:B24 team member %s is rate limited", async (method) => {
    const owner = person();
    const { id } = await createOrg(owner);
    const path = `/api/orgs/${id}/teams/${await createTeam(owner, id)}/members/missing`;
    const response = await call(owner, method, path, method === "PATCH" ? { role: "lead" } : undefined);
    expect(response.headers.get("x-ratelimit-limit")).toBe("20");
  });

  it("c:B25 revoking an invitation writes an audit row", async () => {
    const owner = person();
    const { id } = await createOrg(owner);
    await invite(owner, id, person().email);
    const invitationId = invitationFor(id)?.id ?? "";
    await call(owner, "DELETE", `/api/orgs/${id}/invitations/${invitationId}`);
    expect(actionsOn(invitationId)).toEqual(["organization.invite", "organization.invitation.revoke"]);
  });
});
