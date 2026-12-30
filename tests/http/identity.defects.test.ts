import { createKey, createUser, deps, errorOf, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { alertsTo, Browser, register, signedIn, userByEmail } from "#root/tests/http/auth-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import * as tables from "#lib/server/db/tables/index.ts";

describe("identity defects", () => {
  it("A-13 carries the accepted terms version on the session user", async () => {
    const { browser } = await signedIn();
    expect(await (await browser.post("/api/terms/accept")).json()).toEqual({ success: true });
    const user = await browser.sessionUser();
    expect(user?.["termsAcceptedAt"]).toBeTruthy();
    expect(typeof user?.["termsAcceptedVersion"]).toBe("string");
  });

  it("A-18 refuses the sessions and keys of accounts that are not active", async () => {
    for (const change of [
      { status: "suspended" as const },
      { status: "deactivated" as const },
      { deletedAt: new Date() },
    ]) {
      const id = createUser();
      const cookie = sessionCookie(id);
      const { authorization } = createKey(id, ["admin"]);
      deps.db.update(tables.user).set(change).where(eq(tables.user.id, id)).run();
      expect((await send("/api/api-keys", { headers: { cookie } })).status).toBe(401);
      expect((await send("/api/api-keys", { headers: { authorization } })).status).toBe(401);
      expect((await send("/app", { headers: { cookie } })).status).toBe(302);
    }
  });

  it("b:B02 enforces key scopes and keeps keys off admin routes", async () => {
    const admin = createUser({ role: "admin", twoFactorEnabled: true });
    const narrow = createKey(admin, ["read:items"]);
    const refused = await send("/api/api-keys", { headers: { authorization: narrow.authorization } });
    expect(refused.status).toBe(403);
    expect((await errorOf(refused)).message).toBe("API key missing scope: admin");
    const wide = createKey(admin, ["admin"]);
    const headers = { authorization: wide.authorization };
    expect((await send("/api/admin/api-keys", { headers })).status).toBe(403);
  });

  it("b:B04 revokes a key once and answers 404 the second time", async () => {
    const { browser } = await signedIn();
    const created = await browser.post("/api/api-keys", { name: "k", scopes: ["admin"] });
    const { id } = (await created.json()) as { id: string };
    const first = await browser.post(`/api/api-keys/${id}/revoke`);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ success: true });
    expect((await browser.post(`/api/api-keys/${id}/revoke`)).status).toBe(404);
  });

  it("b:B32 requires two-factor from an admin", async () => {
    const cookie = sessionCookie(createUser({ role: "admin" }));
    expect((await send("/api/admin/api-keys", { headers: { cookie } })).status).toBe(403);
  });

  it("A-39 serves /api/auth from one place only", async () => {
    const { mountedApi } = await import("#src/api.server.ts");
    const declared = mountedApi(deps).routeList.filter((route) => route.path.startsWith("/api/auth"));
    expect(declared).toEqual([]);
  });

  it("A-41 signs up and in on a database built from the migrations alone", async () => {
    const { browser, email } = await register();
    expect((await browser.signIn(email)).status).toBe(200);
    const account = deps.db
      .select()
      .from(tables.account)
      .where(eq(tables.account.userId, userByEmail(email).id))
      .get();
    expect(account).toMatchObject({ providerId: "credential", accountId: userByEmail(email).id });
  });

  it("alerts go to the account that was signed in to, though nobody was signed in before", async () => {
    const { email } = await register();
    await new Browser("192.0.2.10").signIn(email);
    await new Browser("192.0.2.11").signIn(email);
    expect(alertsTo(email, "new device")).toBe(1);
    for (let attempt = 0; attempt < 5; attempt++) await new Browser().signIn(email, "wrong-password-entirely");
    expect(alertsTo(email, "account locked")).toBe(1);
  });
});
