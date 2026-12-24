import { createKey, createUser, deps, send } from "#root/tests/http/gateway-harness.ts";
import { call, createOrg, createTeam, invite, join, memberIdOf, person } from "#root/tests/http/orgs-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { auditLog, organization, subscription, subscriptionPlan } from "#lib/server/db/tables/index.ts";

const actionsBy = (userId: string) =>
  deps.db
    .select()
    .from(auditLog)
    .where(eq(auditLog.userId, userId))
    .all()
    .map((row) => row.action);

describe("organizations", () => {
  it("creates, lists, reads, renames and soft deletes", async () => {
    const owner = person();
    const response = await call(owner, "POST", "/api/orgs", { name: "Acme Works", description: "d" });
    expect(response.status).toBe(201);
    const { id, slug } = (await response.json()) as { id: string; slug: string };
    expect(slug).toBe("acme-works");
    const list = (await (await call(owner, "GET", "/api/orgs")).json()) as { organizations: unknown[] };
    expect(list.organizations).toMatchObject([{ id, role: "owner", ownerId: owner.id }]);
    expect(await (await call(owner, "GET", `/api/orgs/${id}`)).json()).toMatchObject({
      membership: { role: "owner" },
      organization: { id, name: "Acme Works", description: "d" },
    });
    expect((await call(owner, "PATCH", `/api/orgs/${id}`, { name: "Acme Two" })).status).toBe(200);
    expect((await call(owner, "DELETE", `/api/orgs/${id}`)).status).toBe(204);
    expect((await call(owner, "GET", `/api/orgs/${id}`)).status).toBe(404);
    expect(actionsBy(owner.id)).toEqual(["organization.create", "organization.update", "organization.delete"]);
  });

  it("refuses a taken slug on rename and a delete with an active subscription", async () => {
    const owner = person();
    const first = await createOrg(owner, "Taken Name");
    const second = await createOrg(owner, "Other Name");
    expect((await call(owner, "PATCH", `/api/orgs/${second.id}`, { name: "Taken Name" })).status).toBe(409);
    const planId = deps.db.select().from(subscriptionPlan).get()?.id ?? "";
    deps.db
      .insert(subscription)
      .values({
        organizationId: first.id,
        userId: owner.id,
        planId,
        status: "active",
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 1000),
      })
      .run();
    expect((await call(owner, "DELETE", `/api/orgs/${first.id}`)).status).toBe(400);
    expect(deps.db.select().from(organization).where(eq(organization.id, first.id)).get()?.deletedAt).toBeNull();
  });

  it("is closed to strangers, anonymous callers, keys and low roles", async () => {
    const owner = person();
    const { id } = await createOrg(owner);
    expect((await send("/api/orgs")).status).toBe(401);
    const { authorization } = createKey(createUser(), ["admin"]);
    expect((await send("/api/orgs", { headers: { authorization } })).status).toBe(401);
    expect((await call(person(), "GET", `/api/orgs/${id}`)).status).toBe(403);
    const viewer = await join(owner, id, "viewer");
    expect((await call(viewer, "GET", `/api/orgs/${id}/members`)).status).toBe(200);
    expect((await call(viewer, "PATCH", `/api/orgs/${id}`, { name: "Nope" })).status).toBe(403);
    expect((await call(viewer, "POST", `/api/orgs/${id}/teams`, { name: "Nope" })).status).toBe(403);
    expect((await invite(viewer, id, "x@example.com")).status).toBe(403);
    expect((await call(owner, "POST", `/api/orgs/${id}/leave`)).status).toBe(403);
    expect((await call(owner, "POST", "/api/orgs", { name: "" })).status).toBe(400);
  });

  it("changes roles, removes members and transfers ownership", async () => {
    const owner = person();
    const { id } = await createOrg(owner);
    const admin = await join(owner, id, "admin");
    const member = await join(owner, id);
    const adminRow = await memberIdOf(owner, id, admin.id);
    const memberRow = await memberIdOf(owner, id, member.id);
    const ownerRow = await memberIdOf(owner, id, owner.id);
    const patch = (who: typeof owner, row: string, role: string) =>
      call(who, "PATCH", `/api/orgs/${id}/members/${row}`, { role });
    expect((await patch(admin, ownerRow, "member")).status).toBe(403);
    expect((await patch(owner, adminRow, "owner")).status).toBe(403);
    expect((await patch(admin, adminRow, "member")).status).toBe(403);
    expect((await patch(admin, memberRow, "viewer")).status).toBe(200);
    expect((await call(admin, "DELETE", `/api/orgs/${id}/members/${ownerRow}`)).status).toBe(403);
    expect((await call(admin, "DELETE", `/api/orgs/${id}/members/${adminRow}`)).status).toBe(400);
    expect((await call(admin, "DELETE", `/api/orgs/${id}/members/${memberRow}`)).status).toBe(200);
    const transfer = (who: typeof owner, newOwnerId: string) =>
      call(who, "POST", `/api/orgs/${id}/transfer-ownership`, { newOwnerId });
    expect((await transfer(admin, admin.id)).status).toBe(403);
    expect((await transfer(owner, member.id)).status).toBe(404);
    expect((await transfer(owner, admin.id)).status).toBe(200);
    expect(deps.db.select().from(organization).where(eq(organization.id, id)).get()?.ownerId).toBe(admin.id);
    expect((await transfer(owner, admin.id)).status).toBe(403);
    expect((await transfer(admin, admin.id)).status).toBe(400);
  });
});

describe("invitations", () => {
  it("lists, revokes, accepts once and only for the addressee", async () => {
    const owner = person();
    const { id } = await createOrg(owner);
    const guest = person();
    const first = await invite(owner, id, guest.email);
    expect(first.status).toBe(201);
    expect((await invite(owner, id, guest.email)).status).toBe(409);
    const pending = (await (await call(owner, "GET", `/api/orgs/${id}/invitations`)).json()) as {
      invitations: { id: string }[];
    };
    const invitationId = pending.invitations[0]?.id ?? "";
    expect((await call(owner, "DELETE", `/api/orgs/${id}/invitations/${invitationId}`)).status).toBe(200);
    expect((await call(owner, "DELETE", `/api/orgs/${id}/invitations/${invitationId}`)).status).toBe(404);
    expect((await call(guest, "POST", `/api/invitations/${first.token}/accept`)).status).toBe(404);
    const { token } = await invite(owner, id, guest.email);
    expect((await call(person(), "POST", `/api/invitations/${token}/accept`)).status).toBe(403);
    const accepted = await call(guest, "POST", `/api/invitations/${token}/accept`);
    expect(await accepted.json()).toEqual({ organizationId: id, success: true });
    expect((await call(guest, "POST", `/api/invitations/${token}/accept`)).status).toBe(409);
    expect((await invite(owner, id, guest.email)).status).toBe(409);
  });

  it("serves an organizations scoped key", async () => {
    const id = createUser();
    const read = createKey(id, ["read:organizations"]);
    const items = createKey(id, ["read:items"]);
    const get = (authorization: string) => send("/api/invitations", { headers: { authorization } });
    expect((await get(read.authorization)).status).toBe(200);
    expect((await get(items.authorization)).status).toBe(403);
  });
});

describe("teams", () => {
  it("creates, reads, updates, manages members and deletes", async () => {
    const owner = person();
    const { id } = await createOrg(owner);
    const member = await join(owner, id);
    const teamId = await createTeam(owner, id);
    const base = `/api/orgs/${id}/teams/${teamId}`;
    expect(await (await call(member, "GET", base)).json()).toMatchObject({ teamMembership: null });
    expect((await call(member, "PATCH", base, { name: "Nope" })).status).toBe(403);
    expect((await call(owner, "PATCH", base, { name: "Platform" })).status).toBe(200);
    expect((await call(owner, "POST", `${base}/members`, { userId: person().id })).status).toBe(403);
    const added = await call(owner, "POST", `${base}/members`, { userId: member.id });
    expect(added.status).toBe(201);
    const { id: rowId } = (await added.json()) as { id: string };
    expect((await call(owner, "POST", `${base}/members`, { userId: member.id })).status).toBe(409);
    expect((await call(owner, "PATCH", `${base}/members/${rowId}`, { role: "lead" })).status).toBe(200);
    const roster = (await (await call(owner, "GET", `${base}/members`)).json()) as { members: unknown[] };
    expect(roster.members).toHaveLength(2);
    expect((await call(member, "DELETE", `${base}/members/${rowId}`)).status).toBe(400);
    expect((await call(owner, "DELETE", `${base}/members/${rowId}`)).status).toBe(200);
    const other = await createOrg(owner);
    expect((await call(owner, "GET", `/api/orgs/${other.id}/teams/${teamId}`)).status).toBe(403);
    expect((await call(owner, "DELETE", base)).status).toBe(204);
    expect((await call(owner, "GET", base)).status).toBe(404);
    const list = (await (await call(owner, "GET", `/api/orgs/${id}/teams`)).json()) as { teams: unknown[] };
    expect(list.teams).toEqual([]);
  });
});
