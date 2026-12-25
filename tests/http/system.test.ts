import { createKey, createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { item, user } from "#lib/server/db/tables/index.ts";

const cleanup = (headers: Record<string, string>) =>
  send("/api/admin/cleanup", { method: "POST", headers: { origin: ORIGIN, ...headers } });

const admin = () => createUser({ role: "admin", twoFactorEnabled: true });

describe("POST /api/admin/cleanup", () => {
  it("refuses anonymous callers, users, admins without a second factor and keys", async () => {
    expect((await cleanup({})).status).toBe(401);
    expect((await cleanup({ cookie: sessionCookie(createUser()) })).status).toBe(403);
    expect((await cleanup({ cookie: sessionCookie(createUser({ role: "admin" })) })).status).toBe(403);
    expect((await cleanup({ authorization: createKey(admin(), ["admin"]).authorization })).status).toBe(403);
  });

  it("purges old soft deleted items, lifts expired bans and reports the counts", async () => {
    const owner = createUser();
    const old = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    deps.db.insert(item).values({ userId: owner, name: "old", deletedAt: old }).run();
    const banned = createUser({ status: "suspended" });
    deps.db.update(user).set({ banExpiresAt: old }).where(eq(user.id, banned)).run();

    const response = await cleanup({ cookie: sessionCookie(admin()) });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { cutoff: string };
    expect(body).toMatchObject({
      announcements: { activated: 0, deactivated: 0 },
      expiredBans: 1,
      purged: { apiKeys: 0, items: 1, loginAttempts: 0, oAuthStates: 0, organizations: 0, posts: 0, uploads: 0 },
    });
    expect(Number.isNaN(Date.parse(body.cutoff))).toBe(false);
    expect(deps.db.select().from(user).where(eq(user.id, banned)).get()?.status).toBe("active");
  });

  it("allows 5 runs a minute", async () => {
    const cookie = sessionCookie(admin());
    for (let run = 0; run < 5; run++) expect((await cleanup({ cookie })).status).toBe(200);
    expect((await cleanup({ cookie })).status).toBe(429);
  });
});
