import { createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";
import { and, eq } from "drizzle-orm";

import { createOrganization } from "#lib/domains/orgs/service.server.ts";
import { getPermissions } from "#lib/permissions.ts";
import { auditLog, organizationMember, team, teamMember } from "#lib/server/db/tables/index.ts";

function call(userId: string | null, method: string, path: string, body?: unknown) {
  const text = body === undefined ? "" : JSON.stringify(body);
  return send(path, {
    method,
    ...(text ? { body: text } : {}),
    headers: {
      origin: ORIGIN,
      ...(userId ? { cookie: sessionCookie(userId) } : {}),
      ...(method === "GET" ? {} : { "content-length": String(Buffer.byteLength(text)) }),
      ...(text ? { "content-type": "application/json" } : {}),
    },
  });
}

async function orgWith(role: "admin" | "member" | "viewer") {
  const owner = createUser();
  const member = createUser();
  const org = await createOrganization(deps.db, owner, { name: Bun.randomUUIDv7() });
  deps.db.insert(organizationMember).values({ organizationId: org.id, userId: member, role }).run();
  return { owner, member, org };
}

const memberships = (organizationId: string, userId: string) =>
  deps.db
    .select()
    .from(organizationMember)
    .where(and(eq(organizationMember.organizationId, organizationId), eq(organizationMember.userId, userId)))
    .all();

const leave = (userId: string, slug: string) => call(userId, "POST", `/api/orgs/${slug}/leave`);

describe("Organization leave endpoint validation", () => {
  it("refuses the owner and lets every other role leave", async () => {
    for (const role of ["admin", "member", "viewer"] as const) {
      const { owner, member, org } = await orgWith(role);

      expect((await leave(owner, org.id)).status).toBeGreaterThanOrEqual(400);
      expect((await leave(member, org.id)).status).toBe(200);
      expect(memberships(org.id, owner)).toHaveLength(1);
      expect(memberships(org.id, member)).toEqual([]);
    }
  });

  it("org.leave permission is granted to all roles", () => {
    for (const role of ["owner", "admin", "member", "viewer"] as const) {
      expect(getPermissions(role)).toContain("org.leave");
    }
  });

  it("writes an organization.member audit entry when a member leaves", async () => {
    const { member, org } = await orgWith("member");

    await leave(member, org.id);

    const actions = deps.db.select().from(auditLog).where(eq(auditLog.userId, member)).all();
    expect(actions.some((entry) => entry.action.startsWith("organization.member"))).toBe(true);
  });

  it("keeps one membership per user and organization", async () => {
    const { member, org } = await orgWith("member");

    expect(() =>
      deps.db.insert(organizationMember).values({ organizationId: org.id, userId: member, role: "admin" }).run(),
    ).toThrow("UNIQUE");
  });
});

describe("Team member composite unique constraint", () => {
  it("should prevent duplicate team memberships", async () => {
    const { member, org } = await orgWith("member");
    const teamId = Bun.randomUUIDv7();
    deps.db.insert(team).values({ id: teamId, organizationId: org.id, name: "T" }).run();
    const join = () => deps.db.insert(teamMember).values({ teamId, userId: member }).run();

    join();

    expect(join).toThrow("UNIQUE");
  });
});
