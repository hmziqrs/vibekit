import { afterAll, describe, expect, it } from "bun:test";

import {
  announcement,
  apiKey,
  apiKeyUsageLog,
  auditLog,
  blogPost,
  item,
  oauthState,
  organization,
  rateLimitLog,
  subscription,
  subscriptionPlan,
  user,
} from "#lib/server/db/tables/index.ts";
import { runCleanup } from "#lib/domains/system/cleanup.server.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const temporary = temporaryDatabase();
afterAll(temporary.remove);
const { db } = temporary;

const now = new Date("2030-06-01T00:00:00Z");
const old = new Date("2030-01-01T00:00:00Z");
const recent = new Date("2030-05-20T00:00:00Z");
const later = new Date("2030-07-01T00:00:00Z");

function seed(): void {
  db.insert(user)
    .values([
      { id: "banned", name: "B", email: "b@example.test", status: "suspended", banExpiresAt: old, banReason: "x" },
      { id: "gone", name: "G", email: "g@example.test", deletedAt: old },
    ])
    .run();
  for (const [id, deletedAt] of [
    ["old", old],
    ["recent", recent],
  ] as const) {
    db.insert(blogPost).values({ id, authorId: "gone", title: id, slug: id, deletedAt }).run();
    db.insert(item).values({ id, userId: "gone", name: id, deletedAt }).run();
  }
  for (const id of ["dead-org", "paying-org"]) {
    db.insert(organization).values({ id, name: id, slug: id, ownerId: "gone", deletedAt: old }).run();
  }
  const [plan] = db.select().from(subscriptionPlan).all();
  db.insert(subscription)
    .values({
      organizationId: "paying-org",
      planId: plan?.id ?? "",
      status: "active",
      currentPeriodStart: old,
      currentPeriodEnd: later,
    })
    .run();
  const key = { userId: "gone", keyPrefix: "vk", name: "k", scopes: [] };
  db.insert(apiKey)
    .values([
      { ...key, id: "expired", keyHash: "1", expiresAt: old },
      { ...key, id: "valid", keyHash: "2", expiresAt: later },
    ])
    .run();
  db.insert(apiKeyUsageLog)
    .values({ apiKeyId: "expired", endpoint: "/", method: "GET", statusCode: 200, createdAt: old })
    .run();
  db.insert(announcement)
    .values([
      { id: "starts", message: "a", isActive: false, startsAt: old },
      { id: "ends", message: "b", isActive: true, endsAt: old },
    ])
    .run();
  db.insert(rateLimitLog)
    .values([
      { key: "ended", resetAt: old.getTime() },
      { key: "live", resetAt: later.getTime() },
    ])
    .run();
  db.insert(oauthState)
    .values({ data: { provider: "slack", userId: "gone" }, createdAt: new Date(0) })
    .run();
}

const ids = (rows: { id: string }[]) => rows.map((row) => row.id).toSorted();

describe("runCleanup", () => {
  it("runs every step and reports counts", async () => {
    seed();
    expect(await runCleanup(db, now)).toEqual({
      cutoff: "2030-05-02T00:00:00.000Z",
      announcements: { activated: 1, deactivated: 1 },
      expiredBans: 1,
      purged: {
        apiKeys: 1,
        items: 1,
        loginAttempts: 0,
        oAuthStates: 1,
        organizations: 1,
        posts: 1,
        rateLimits: 1,
        uploads: 0,
      },
    });
    expect(ids(db.select().from(blogPost).all())).toEqual(["recent"]);
    expect(ids(db.select().from(item).all())).toEqual(["recent"]);
    expect(ids(db.select().from(organization).all())).toEqual(["paying-org"]);
    expect(ids(db.select().from(apiKey).all())).toEqual(["valid"]);
    expect(db.select().from(apiKeyUsageLog).all()).toHaveLength(1);
    expect(ids(db.select().from(user).all())).toEqual(["banned", "gone"]);
    expect(
      db
        .select()
        .from(user)
        .all()
        .find((row) => row.id === "banned"),
    ).toMatchObject({
      status: "active",
      banExpiresAt: null,
      banReason: null,
    });
    expect(db.select().from(auditLog).all()).toMatchObject([
      { action: "user.unban", entityId: "banned", userId: null, metadata: '{"reason":"auto_expired"}' },
    ]);
  });
});
