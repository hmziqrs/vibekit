import { createKey, createUser, deps, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

import { auditLog, securityEvent } from "#lib/server/db/tables/index.ts";

interface Listed {
  events?: Record<string, unknown>[];
  entries?: Record<string, unknown>[];
}

const listed = async (path: string, headers: Record<string, string>) =>
  (await (await send(path, { headers })).json()) as Listed;

describe("activity of the caller", () => {
  it("lists only their own security events, newest first, up to the limit", async () => {
    const userId = createUser();
    const other = createUser();
    for (const [owner, eventType, at] of [
      [userId, "login", 1000],
      [userId, "logout", 2000],
      [other, "login", 3000],
    ] as const) {
      deps.db
        .insert(securityEvent)
        .values({ userId: owner, eventType, createdAt: new Date(at) })
        .run();
    }
    const cookie = sessionCookie(userId);
    const { events } = await listed("/api/security-events", { cookie });
    expect(events?.map((event) => event["eventType"])).toEqual(["logout", "login"]);
    expect(events?.[0]).not.toHaveProperty("userId");
    expect((await listed("/api/security-events?limit=1", { cookie })).events).toHaveLength(1);
  });

  it("lists only their own audit entries", async () => {
    const userId = createUser();
    deps.db.insert(auditLog).values({ userId, action: "item.update", entityId: "i1", entityType: "item" }).run();
    deps.db.insert(auditLog).values({ userId: null, action: "system.job", entityId: "j", entityType: "job" }).run();
    const { entries } = await listed("/api/audit-log", { cookie: sessionCookie(userId) });
    expect(entries?.map((entry) => entry["action"])).toEqual(["item.update"]);
  });

  it("needs a session or an admin scoped key", async () => {
    const scoped = createKey(createUser(), ["read:items"]);
    const full = createKey(createUser(), ["admin"]);
    for (const path of ["/api/security-events", "/api/audit-log"]) {
      expect((await send(path)).status).toBe(401);
      expect((await send(path, { headers: { authorization: scoped.authorization } })).status).toBe(403);
      expect((await send(path, { headers: { authorization: full.authorization } })).status).toBe(200);
    }
  });
});
