import { createKey, createUser, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { call, person } from "#root/tests/http/orgs-client.ts";
import { describe, expect, it } from "bun:test";

describe("dashboard", () => {
  it("counts the caller's own items", async () => {
    const who = person();
    await call(who, "POST", "/api/items", { name: "one" });
    const response = await call(who, "GET", "/api/stats");
    expect(await response.json()).toEqual({ activeItems: 1, itemsThisWeek: 1, totalItems: 1 });
    expect((await send("/api/stats")).status).toBe(401);
  });

  it("gives admin totals to two-factor admins only", async () => {
    const adminId = createUser({ role: "admin", twoFactorEnabled: true });
    expect((await call(person(), "GET", "/api/admin/stats")).status).toBe(403);
    const { authorization } = createKey(adminId, ["admin"]);
    expect((await send("/api/admin/stats", { headers: { authorization } })).status).toBe(403);
    const response = await call({ cookie: sessionCookie(adminId) }, "GET", "/api/admin/stats");
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(Object.keys(body).toSorted()).toEqual(["audit", "items", "posts", "users"]);
  });
});
