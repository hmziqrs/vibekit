import { acceptInvitation, inviteMember } from "#lib/domains/orgs/invitations.server.ts";
import { getPermissions, hasPermission, ORG_ACTIONS } from "#lib/permissions.ts";
import {
  createOrganizationSchema,
  inviteMemberSchema,
  transferOwnershipSchema,
  updateMemberRoleSchema,
  updateOrganizationSchema,
} from "#lib/validators/organization.ts";
import { afterAll, describe, expect, it } from "bun:test";

import { createOrganization } from "#lib/domains/orgs/service.server.ts";
import { organizationInvitation, user } from "#lib/server/db/tables/index.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const temporary = temporaryDatabase();
afterAll(temporary.remove);
const { db } = temporary;
db.insert(user).values({ id: "owner", name: "Owner", email: "owner@example.test" }).run();

const slugFor = async (name: string) => (await createOrganization(db, "owner", { name })).slug;

describe("organization slug generation", () => {
  it.each([
    ["a simple name", "Acme Corp", "acme-corp"],
    ["special characters", "Hello, World! #2024", "hello-world-2024"],
    ["leading and trailing hyphens", "--test org--", "test-org"],
    ["multiple consecutive special characters", "My   Great   Org!!!", "my-great-org"],
    ["mixed case and numbers", "MyApp 123", "myapp-123"],
    ["accented letters", "Café Münster", "caf-m-nster"],
    ["mixed Latin and non-Latin", "MyOrg 私の組織", "myorg"],
  ])("builds a slug from %s", async (_case, name, slug) => {
    expect(await slugFor(name)).toBe(slug);
  });

  it.each(["", "!@#$%", "مؤسستي", "我的组织", "私の組織"])("falls back when %p leaves nothing", async (name) => {
    expect(await slugFor(name)).toMatch(/^org-[0-9a-f]{8}(-[a-z0-9]+)?$/);
  });
});

describe("creating organizations", () => {
  it("validates valid input", () => {
    const result = createOrganizationSchema.safeParse({ name: "Acme Corp" });
    expect(result.success).toBe(true);
  });

  it("validates with optional description", () => {
    const result = createOrganizationSchema.safeParse({
      description: "A test org",
      name: "Acme Corp",
    });
    expect(result.success).toBe(true);
  });

  it("requires name", () => {
    const result = createOrganizationSchema.safeParse({ description: "No name" });
    expect(result.success).toBe(false);
  });

  it("rejects empty name", () => {
    const result = createOrganizationSchema.safeParse({ name: "" });
    expect(result.success).toBe(false);
  });

  it("rejects name over 100 chars", () => {
    const result = createOrganizationSchema.safeParse({ name: "a".repeat(101) });
    expect(result.success).toBe(false);
  });

  it("rejects description over 500 chars", () => {
    const result = createOrganizationSchema.safeParse({
      description: "a".repeat(501),
      name: "Test",
    });
    expect(result.success).toBe(false);
  });
});

describe("updating organizations", () => {
  it("validates valid input", () => {
    const result = updateOrganizationSchema.safeParse({ name: "Updated Org" });
    expect(result.success).toBe(true);
  });

  it("allows null description", () => {
    const result = updateOrganizationSchema.safeParse({
      description: null,
      name: "Org",
    });
    expect(result.success).toBe(true);
  });

  it("requires name", () => {
    const result = updateOrganizationSchema.safeParse({ description: "No name" });
    expect(result.success).toBe(false);
  });
});

describe("updating member roles", () => {
  const validRoles = ["owner", "admin", "member", "viewer"] as const;

  it("accepts owner role", () => {
    const result = updateMemberRoleSchema.safeParse({ role: validRoles[0] });
    expect(result.success).toBe(true);
  });

  it("accepts admin role", () => {
    const result = updateMemberRoleSchema.safeParse({ role: validRoles[1] });
    expect(result.success).toBe(true);
  });

  it("accepts member role", () => {
    const result = updateMemberRoleSchema.safeParse({ role: validRoles[2] });
    expect(result.success).toBe(true);
  });

  it("accepts viewer role", () => {
    const result = updateMemberRoleSchema.safeParse({ role: validRoles[3] });
    expect(result.success).toBe(true);
  });

  it("rejects invalid role", () => {
    const result = updateMemberRoleSchema.safeParse({ role: "superadmin" });
    expect(result.success).toBe(false);
  });

  it("rejects missing role", () => {
    const result = updateMemberRoleSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

describe("inviting members", () => {
  it("validates valid input", () => {
    const result = inviteMemberSchema.safeParse({ email: "user@example.com" });
    expect(result.success).toBe(true);
  });

  it("validates with explicit role", () => {
    const result = inviteMemberSchema.safeParse({ email: "user@example.com", role: "admin" });
    expect(result.success).toBe(true);
  });

  it("rejects invalid email", () => {
    const result = inviteMemberSchema.safeParse({ email: "not-an-email" });
    expect(result.success).toBe(false);
  });

  it("defaults role to member", () => {
    const result = inviteMemberSchema.safeParse({ email: "user@example.com" });
    expect(result.success).toBe(true);
    expect(result.success && result.data.role).toBe("member");
  });

  it("rejects owner role in invite", () => {
    const result = inviteMemberSchema.safeParse({ email: "user@example.com", role: "owner" });
    expect(result.success).toBe(false);
  });
});

describe("transferring ownership", () => {
  it("validates valid input", () => {
    const result = transferOwnershipSchema.safeParse({ newOwnerId: "abc-123" });
    expect(result.success).toBe(true);
  });

  it("rejects empty newOwnerId", () => {
    const result = transferOwnershipSchema.safeParse({ newOwnerId: "" });
    expect(result.success).toBe(false);
  });

  it("rejects missing newOwnerId", () => {
    const result = transferOwnershipSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

describe("organization role hierarchy", () => {
  it("owner can do everything", () => {
    expect(getPermissions("owner").toSorted()).toEqual([...ORG_ACTIONS].toSorted());
  });

  it("admin can manage members but not transfer", () => {
    expect(hasPermission("admin", "org.members.invite")).toBe(true);
    expect(hasPermission("admin", "org.transfer")).toBe(false);
  });

  it("member can only read and participate", () => {
    expect(hasPermission("member", "org.read")).toBe(true);
    expect(hasPermission("member", "org.members.invite")).toBe(false);
  });

  it("viewer has read-only access", () => {
    expect(hasPermission("viewer", "org.read")).toBe(true);
    expect(hasPermission("viewer", "org.update")).toBe(false);
  });
});

describe("invitation expiry", () => {
  const DAY_MS = 24 * 60 * 60 * 1000;

  async function invite(expiresInMs: number): Promise<string> {
    const invitee = Bun.randomUUIDv7();
    const email = `${invitee}@example.test`;
    temporary.db.insert(user).values({ id: invitee, name: "I", email }).run();
    const org = await createOrganization(temporary.db, "owner", { name: invitee });
    temporary.db
      .insert(organizationInvitation)
      .values({
        organizationId: org.id,
        email,
        invitedBy: "owner",
        token: invitee,
        expiresAt: new Date(Date.now() + expiresInMs),
      })
      .run();
    return invitee;
  }

  it("lasts 7 days from creation", async () => {
    const org = await createOrganization(temporary.db, "owner", { name: "Expiring" });
    const context = { org: { id: org.id, name: org.name }, userId: "owner" };
    const deps = {
      db: temporary.db,
      env: { origin: "https://vibekit.link" },
      email: { send: () => Promise.resolve() },
    };
    const before = Date.now();

    const { expiresAt } = await inviteMember(deps as never, context as never, {
      email: "a@example.test",
      role: "member",
    });

    expect(Math.round((expiresAt.getTime() - before) / DAY_MS)).toBe(7);
  });

  it("refuses an expired invitation", async () => {
    const invitee = await invite(-1000);

    await expect(acceptInvitation(temporary.db, invitee, invitee)).rejects.toThrow("expired");
  });

  it("accepts a valid invitation", async () => {
    const invitee = await invite(7 * DAY_MS);

    expect(await acceptInvitation(temporary.db, invitee, invitee)).toBeString();
  });
});
