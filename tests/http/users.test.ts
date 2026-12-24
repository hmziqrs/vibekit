import { createKey, createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { apiKey, auditLog, session, user } from "#lib/server/db/tables/index.ts";

const adminId = () => createUser({ role: "admin", twoFactorEnabled: true });
const rowOf = (id: string) => deps.db.select().from(user).where(eq(user.id, id)).get();

function call(cookie: string, method: string, path: string, body?: unknown) {
  return send(path, {
    method,
    headers: { cookie, origin: ORIGIN, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const actionsOn = (id: string) =>
  deps.db
    .select()
    .from(auditLog)
    .where(eq(auditLog.entityId, id))
    .all()
    .map((row) => row.action);

describe("onboarding", () => {
  it("clamps the step, saves completion and rejects bad input", async () => {
    const cookie = sessionCookie(createUser());
    expect((await call(cookie, "POST", "/api/user/onboarding", { step: 9, completed: true })).status).toBe(200);
    const state = await call(cookie, "GET", "/api/user/onboarding");
    expect(await state.json()).toEqual({ completed: true, step: 3 });
    expect((await call(cookie, "POST", "/api/user/onboarding", { step: "two" })).status).toBe(400);
  });
});

describe("self service access", () => {
  it("needs a session or an admin scoped key", async () => {
    expect((await send("/api/user/onboarding")).status).toBe(401);
    const id = createUser();
    const scoped = createKey(id, ["read:items"]);
    const full = createKey(id, ["admin"]);
    const get = (authorization: string) => send("/api/user/onboarding", { headers: { authorization } });
    expect((await get(scoped.authorization)).status).toBe(403);
    expect((await get(full.authorization)).status).toBe(200);
  });

  it("allows one export an hour", async () => {
    const cookie = sessionCookie(createUser());
    expect((await call(cookie, "GET", "/api/account/export")).status).toBe(200);
    expect((await call(cookie, "GET", "/api/account/export")).status).toBe(429);
  });
});

describe("admin users", () => {
  it("is closed to users and keys", async () => {
    expect((await send("/api/admin/users")).status).toBe(401);
    expect((await call(sessionCookie(createUser()), "GET", "/api/admin/users")).status).toBe(403);
    const { authorization } = createKey(adminId(), ["admin"]);
    expect((await send("/api/admin/users", { headers: { authorization } })).status).toBe(403);
  });

  it("searches with literal wildcards and returns one user with counts", async () => {
    const cookie = sessionCookie(adminId());
    const id = createUser();
    deps.db.update(user).set({ displayName: "100%_match" }).where(eq(user.id, id)).run();
    const list = await call(cookie, "GET", "/api/admin/users?search=100%25_&limit=5");
    expect(await list.json()).toMatchObject({ total: 1, users: [{ id }] });
    const detail = await call(cookie, "GET", `/api/admin/users/${id}`);
    expect(await detail.json()).toMatchObject({ items: 0, organizations: 0, audit: [], user: { id } });
    expect((await call(cookie, "GET", "/api/admin/users/missing")).status).toBe(404);
  });

  it("validates PATCH and protects the acting admin", async () => {
    const actor = adminId();
    const cookie = sessionCookie(actor);
    const id = createUser();
    const invalid = await call(cookie, "PATCH", `/api/admin/users/${id}`, { role: "owner" });
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({ error: { code: "bad_request", details: [{ path: "role" }] } });
    expect((await call(cookie, "PATCH", `/api/admin/users/${id}`, {})).status).toBe(400);
    expect((await call(cookie, "PATCH", `/api/admin/users/${actor}`, { role: "user" })).status).toBe(400);
    const renamed = await call(cookie, "PATCH", `/api/admin/users/${id}`, { displayName: "Renamed" });
    expect(await renamed.json()).toMatchObject({ user: { id, displayName: "Renamed" } });
    expect(actionsOn(id)).toEqual(["user.update"]);
  });

  it("bans, revokes access, then unbans", async () => {
    const actor = adminId();
    const cookie = sessionCookie(actor);
    const id = createUser();
    sessionCookie(id);
    createKey(id, ["admin"]);
    const ban = () => call(cookie, "POST", `/api/admin/users/${id}/ban`, { reason: " spam ", durationDays: 2 });
    expect((await ban()).status).toBe(200);
    expect(rowOf(id)).toMatchObject({ status: "suspended", banReason: "spam" });
    expect(deps.db.select().from(session).where(eq(session.userId, id)).all()).toEqual([]);
    expect(deps.db.select().from(apiKey).where(eq(apiKey.userId, id)).all()).toEqual([]);
    expect((await ban()).status).toBe(400);
    expect((await call(cookie, "POST", `/api/admin/users/${actor}/ban`, { reason: "x" })).status).toBe(400);
    expect((await call(cookie, "POST", `/api/admin/users/${id}/unban`)).status).toBe(200);
    expect(rowOf(id)).toMatchObject({ status: "active", banReason: null, banExpiresAt: null });
    expect((await call(cookie, "POST", `/api/admin/users/${id}/unban`)).status).toBe(400);
    expect(actionsOn(id).toSorted()).toEqual(["user.ban", "user.unban"]);
  });

  it("soft deletes with 204 and refuses self deletion", async () => {
    const actor = adminId();
    const cookie = sessionCookie(actor);
    const id = createUser();
    expect((await call(cookie, "DELETE", `/api/admin/users/${actor}`)).status).toBe(400);
    expect((await call(cookie, "DELETE", `/api/admin/users/${id}`)).status).toBe(204);
    expect(rowOf(id)?.deletedAt).toBeInstanceOf(Date);
    expect((await call(cookie, "DELETE", `/api/admin/users/${id}`)).status).toBe(404);
  });
});
