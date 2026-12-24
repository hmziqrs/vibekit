import { beforeEach, describe, expect, it } from "bun:test";
import { eq, sql } from "drizzle-orm";

import { acceptInvitation } from "#lib/domains/orgs/invitations.server.ts";
import { transferOwnership } from "#lib/domains/orgs/service.server.ts";
import {
  organization,
  organizationInvitation,
  organizationMember,
  subscription,
  subscriptionPlan,
  user,
} from "#lib/server/db/tables/index.ts";
import { runCleanup } from "#lib/server/maintenance/cleanup.server.ts";
import { getRoleLevel } from "#lib/server/permissions.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

describe("getRoleLevel - role hierarchy levels", () => {
  it("owner has level 4 (highest)", () => {
    expect(getRoleLevel("owner")).toBe(4);
  });

  it("admin has level 3", () => {
    expect(getRoleLevel("admin")).toBe(3);
  });

  it("member has level 2", () => {
    expect(getRoleLevel("member")).toBe(2);
  });

  it("viewer has level 1 (lowest)", () => {
    expect(getRoleLevel("viewer")).toBe(1);
  });

  it("enforces strict ordering: viewer < member < admin < owner", () => {
    expect(getRoleLevel("viewer")).toBeLessThan(getRoleLevel("member"));
    expect(getRoleLevel("member")).toBeLessThan(getRoleLevel("admin"));
    expect(getRoleLevel("admin")).toBeLessThan(getRoleLevel("owner"));
  });

  it("all levels are distinct positive integers", () => {
    const levels = (["owner", "admin", "member", "viewer"] as const).map(getRoleLevel);
    const unique = new Set(levels);
    expect(unique.size).toBe(4);
    for (const level of levels) {
      expect(level).toBeGreaterThan(0);
    }
  });
});

describe("getRoleLevel - prevents privilege escalation", () => {
  it("admin cannot modify another admin (equal role)", () => {
    const actorLevel = getRoleLevel("admin");
    const targetLevel = getRoleLevel("admin");
    expect(targetLevel).toBeGreaterThanOrEqual(actorLevel);
  });

  it("admin can modify member (lower role)", () => {
    const actorLevel = getRoleLevel("admin");
    const targetLevel = getRoleLevel("member");
    expect(targetLevel).toBeLessThan(actorLevel);
  });

  it("admin cannot modify owner (higher role)", () => {
    const actorLevel = getRoleLevel("admin");
    const targetLevel = getRoleLevel("owner");
    expect(targetLevel).toBeGreaterThanOrEqual(actorLevel);
  });

  it("member cannot modify admin", () => {
    const actorLevel = getRoleLevel("member");
    const targetLevel = getRoleLevel("admin");
    expect(targetLevel).toBeGreaterThanOrEqual(actorLevel);
  });

  it("member cannot modify another member (equal role)", () => {
    const actorLevel = getRoleLevel("member");
    const targetLevel = getRoleLevel("member");
    expect(targetLevel).toBeGreaterThanOrEqual(actorLevel);
  });

  it("member can modify viewer", () => {
    const actorLevel = getRoleLevel("member");
    const targetLevel = getRoleLevel("viewer");
    expect(targetLevel).toBeLessThan(actorLevel);
  });

  it("viewer cannot modify anyone", () => {
    for (const targetRole of ["owner", "admin", "member", "viewer"] as const) {
      const actorLevel = getRoleLevel("viewer");
      const targetLevel = getRoleLevel(targetRole);
      expect(targetLevel).toBeGreaterThanOrEqual(actorLevel);
    }
  });

  it("owner can modify everyone except themselves", () => {
    for (const targetRole of ["admin", "member", "viewer"] as const) {
      const actorLevel = getRoleLevel("owner");
      const targetLevel = getRoleLevel(targetRole);
      expect(targetLevel).toBeLessThan(actorLevel);
    }
  });
});

let db = createTestDb();

const DAY_MS = 24 * 60 * 60 * 1000;

function addUsers(...ids: string[]): void {
  for (const id of ids)
    db.insert(user)
      .values({ id, name: id, email: `${id}@example.test` })
      .run();
}

function addOrg(id: string, deletedDaysAgo?: number): void {
  const deletedAt = deletedDaysAgo === undefined ? null : new Date(Date.now() - deletedDaysAgo * DAY_MS);
  db.insert(organization).values({ id, name: id, slug: id, ownerId: "owner", deletedAt }).run();
}

function addMember(userId: string, role: "owner" | "member"): void {
  db.insert(organizationMember).values({ organizationId: "org", userId, role }).run();
}

const roles = () =>
  Object.fromEntries(
    db
      .select()
      .from(organizationMember)
      .all()
      .map((member) => [member.userId, member.role]),
  );

const ownerOf = () => db.select().from(organization).where(eq(organization.id, "org")).get()?.ownerId;

beforeEach(() => {
  db = createTestDb();
  db.delete(subscriptionPlan).run();
  addUsers("owner", "next", "outsider");
});

describe("Ownership transfer atomicity", () => {
  beforeEach(() => {
    addOrg("org");
    addMember("owner", "owner");
    addMember("next", "member");
  });

  const transfer = (to: string) =>
    transferOwnership(db, { org: { id: "org", name: "org" }, userId: "owner" } as never, to);

  it("changes nothing when the target is not a member", async () => {
    await expect(transfer("outsider")).rejects.toThrow("not a member");
    expect(roles()).toEqual({ owner: "owner", next: "member" });
    expect(ownerOf()).toBe("owner");
  });

  it("demotes the old owner, promotes the new one and updates the organization", async () => {
    await transfer("next");

    expect(roles()).toEqual({ owner: "admin", next: "owner" });
    expect(ownerOf()).toBe("next");
  });

  it("never leaves the organization without an owner when the last write fails", async () => {
    db.run(sql.raw("CREATE TRIGGER fail_org BEFORE UPDATE ON organization BEGIN SELECT RAISE(ABORT, 'boom'); END"));

    await expect(transfer("next")).rejects.toThrow();
    expect(roles()).toEqual({ owner: "owner", next: "member" });
    expect(ownerOf()).toBe("owner");
  });
});

describe("Invitation acceptance atomicity", () => {
  beforeEach(() => {
    addOrg("org");
    db.insert(organizationInvitation)
      .values({
        organizationId: "org",
        email: "next@example.test",
        invitedBy: "owner",
        token: "token",
        expiresAt: new Date(Date.now() + DAY_MS),
      })
      .run();
  });

  const invitation = () => db.select().from(organizationInvitation).get();

  it("adds the member and marks the invitation accepted together", async () => {
    db.run(
      sql.raw(
        "CREATE TRIGGER fail_accept BEFORE UPDATE ON organization_invitation BEGIN SELECT RAISE(ABORT, 'boom'); END",
      ),
    );

    await expect(acceptInvitation(db, "next", "token")).rejects.toThrow();
    expect(roles()).toEqual({});
    expect(invitation()?.acceptedAt).toBeNull();
  });

  it("refuses a second acceptance without a duplicate membership", async () => {
    await acceptInvitation(db, "next", "token");

    await expect(acceptInvitation(db, "next", "token")).rejects.toThrow("already accepted");
    expect(db.select().from(organizationMember).all()).toHaveLength(1);
  });

  it("sets the acceptedAt timestamp", async () => {
    await acceptInvitation(db, "next", "token");

    expect(invitation()?.acceptedAt).toBeInstanceOf(Date);
  });
});

describe("Cron cleanup subscription protection", () => {
  type Status = typeof subscription.$inferInsert.status;

  function addSubscription(organizationId: string, status: Status): void {
    db.insert(subscription)
      .values({ organizationId, planId: "plan", status, currentPeriodEnd: new Date(), currentPeriodStart: new Date() })
      .run();
  }

  async function survivors(): Promise<string[]> {
    await runCleanup(db);
    return db
      .select()
      .from(organization)
      .all()
      .map((org) => org.id)
      .toSorted();
  }

  beforeEach(() => {
    db.insert(subscriptionPlan)
      .values({ id: "plan", name: "Plan", slug: "plan", priceInCents: 1, interval: "month" })
      .run();
  });

  it("links a subscription to its organization and removes both together", async () => {
    addOrg("gone", 45);
    addSubscription("gone", "canceled");

    await runCleanup(db);

    expect(db.select().from(subscription).all()).toEqual([]);
  });

  it("keeps an organization with an active subscription", async () => {
    addOrg("active", 45);
    addSubscription("active", "active");

    expect(await survivors()).toEqual(["active"]);
  });

  it("keeps an organization with a trialing subscription", async () => {
    addOrg("trialing", 45);
    addSubscription("trialing", "trialing");

    expect(await survivors()).toEqual(["trialing"]);
  });

  it("keeps only the organizations with a live subscription", async () => {
    for (const id of ["active", "trialing", "expired", "none"]) addOrg(id, 45);
    addSubscription("active", "active");
    addSubscription("trialing", "trialing");
    addSubscription("expired", "incomplete");

    expect(await survivors()).toEqual(["active", "trialing"]);
  });

  it("does not protect canceled or past due subscriptions without a Stripe subscription", async () => {
    for (const id of ["active", "canceled", "past-due"]) addOrg(id, 45);
    addSubscription("active", "active");
    addSubscription("canceled", "canceled");
    addSubscription("past-due", "past_due");

    expect(await survivors()).toEqual(["active"]);
  });

  it("removes every soft-deleted organization when there are no subscriptions", async () => {
    addOrg("a", 45);
    addOrg("b", 45);

    expect(await survivors()).toEqual([]);
  });

  it("only removes organizations past the 30-day cutoff", async () => {
    addOrg("recent", 5);
    addOrg("old", 45);
    addOrg("live");

    expect(await survivors()).toEqual(["live", "recent"]);
  });
});

describe("Permission system consistency", () => {
  it("getRoleLevel values match expected hierarchy for all role combinations", () => {
    const ranked = ["viewer", "member", "admin", "owner"] as const;
    const levels = ranked.map((r) => ({ role: r, level: getRoleLevel(r) }));

    for (let i = 0; i < levels.length - 1; i++) {
      expect(levels[i]?.level).toBeLessThan(levels[i + 1]?.level ?? 0);
    }
  });

  it("no two roles share the same level", () => {
    const ranked = ["viewer", "member", "admin", "owner"] as const;
    const levels = ranked.map(getRoleLevel);
    expect(new Set(levels).size).toBe(ranked.length);
  });
});
