import { createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { createOrganization } from "#lib/domains/orgs/service.server.ts";
import { organization, organizationInvitation, organizationMember } from "#lib/server/db/tables/index.ts";
import { transferOwnershipSchema } from "#lib/validators/organization.ts";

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

async function team() {
  const owner = createUser();
  const member = createUser();
  const org = await createOrganization(deps.db, owner, { name: Bun.randomUUIDv7() });
  deps.db.insert(organizationMember).values({ organizationId: org.id, userId: member, role: "member" }).run();
  return { owner, member, org, base: `/api/orgs/${org.id}` };
}

const ownerOf = (id: string) => deps.db.select().from(organization).where(eq(organization.id, id)).get()?.ownerId;

function invite(organizationId: string, invitedBy: string, email: string): string {
  const id = Bun.randomUUIDv7();
  const expiresAt = new Date(Date.now() + 86_400_000);
  deps.db.insert(organizationInvitation).values({ id, organizationId, invitedBy, email, token: id, expiresAt }).run();
  return id;
}

describe("transfer ownership API", () => {
  it("requires authentication", async () => {
    const { member, base } = await team();

    expect((await call(null, "POST", `${base}/transfer-ownership`, { newOwnerId: member })).status).toBe(401);
  });

  it("validates newOwnerId is required", () => {
    expect(transferOwnershipSchema.safeParse({}).success).toBe(false);
  });

  it("validates newOwnerId is non-empty", () => {
    expect(transferOwnershipSchema.safeParse({ newOwnerId: "" }).success).toBe(false);
  });

  it("accepts valid newOwnerId", () => {
    const result = transferOwnershipSchema.safeParse({ newOwnerId: "user-123" });

    expect(result.success && result.data.newOwnerId).toBe("user-123");
  });
});

describe("org invitations API", () => {
  it("list invitations requires auth", async () => {
    const { base } = await team();

    expect((await call(null, "GET", `${base}/invitations`)).status).toBe(401);
  });

  it("revoke invitation requires auth", async () => {
    const { owner, org, base } = await team();
    const id = invite(org.id, owner, "a@example.test");

    expect((await call(null, "DELETE", `${base}/invitations/${id}`)).status).toBe(401);
  });
});

describe("transfer ownership rules", () => {
  it("only the owner can transfer", async () => {
    const { member, base } = await team();

    expect((await call(member, "POST", `${base}/transfer-ownership`, { newOwnerId: member })).status).toBe(403);
  });

  it("refuses a transfer to oneself", async () => {
    const { owner, org, base } = await team();

    expect((await call(owner, "POST", `${base}/transfer-ownership`, { newOwnerId: owner })).status).toBe(400);
    expect(ownerOf(org.id)).toBe(owner);
  });

  it("moves ownership to another member", async () => {
    const { owner, member, org, base } = await team();

    expect((await call(owner, "POST", `${base}/transfer-ownership`, { newOwnerId: member })).status).toBe(200);
    expect(ownerOf(org.id)).toBe(member);
  });
});

describe("invitation revoke", () => {
  it("removes a revoked invitation from the list", async () => {
    const { owner, org, base } = await team();
    const revoked = invite(org.id, owner, "a@example.test");
    const kept = invite(org.id, owner, "b@example.test");

    expect((await call(owner, "DELETE", `${base}/invitations/${revoked}`)).status).toBe(200);

    const listed = await (await call(owner, "GET", `${base}/invitations`)).text();
    expect(listed).toContain(kept);
    expect(listed).not.toContain(revoked);
  });
});
