import { createKey, createUser, deps, errorOf, send } from "#root/tests/http/gateway-harness.ts";
import { signedIn, type Browser } from "#root/tests/http/auth-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import * as tables from "#lib/server/db/tables/index.ts";

interface Created {
  id: string;
  key: string;
  keyPrefix: string;
}

async function createOne(browser: Browser, scopes = ["admin"]): Promise<Created> {
  const response = await browser.post("/api/api-keys", { name: "deploy", scopes });
  expect(response.status).toBe(201);
  return (await response.json()) as Created;
}

async function keysOf(browser: Browser) {
  const response = await browser.request("/api/api-keys");
  return ((await response.json()) as { keys: Record<string, unknown>[] }).keys;
}

const bearer = (key: string) => ({ headers: { authorization: `Bearer ${key}` } });

describe("api keys", () => {
  it("creates, lists, updates and audits a key", async () => {
    const { browser, id } = await signedIn();
    const created = await createOne(browser);
    expect(created.key.startsWith("vk_live_")).toBe(true);
    expect(await keysOf(browser)).toMatchObject([{ id: created.id, name: "deploy", requestCount: 0 }]);
    const updated = await browser.request(`/api/api-keys/${created.id}`, "PATCH", { name: "ci", rateLimit: 9 });
    expect(await updated.json()).toEqual({ success: true });
    expect(await keysOf(browser)).toMatchObject([{ name: "ci", rateLimit: 9 }]);
    const audited = deps.db.select().from(tables.auditLog).where(eq(tables.auditLog.userId, id)).all();
    expect(audited.map((row) => row.action).filter((action) => action.startsWith("api_key."))).toEqual([
      "api_key.created",
      "api_key.updated",
    ]);
  });

  it("audits nothing when the key belongs to someone else", async () => {
    const owner = await signedIn();
    const stranger = await signedIn();
    const { id } = await createOne(owner.browser);
    await stranger.browser.request(`/api/api-keys/${id}`, "PATCH", { name: "taken" });
    await stranger.browser.request(`/api/api-keys/${id}`, "DELETE");
    expect(await keysOf(owner.browser)).toMatchObject([{ id, name: "deploy" }]);
    const audited = deps.db.select().from(tables.auditLog).where(eq(tables.auditLog.userId, stranger.id)).all();
    expect(audited.filter((row) => row.action.startsWith("api_key."))).toEqual([]);
  });

  it("rejects an invalid body with details", async () => {
    const { browser } = await signedIn();
    const response = await browser.post("/api/api-keys", { name: "", scopes: [] });
    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("bad_request");
  });

  it("rotates a key so the old one stops working once the new one is used", async () => {
    const { browser } = await signedIn();
    const created = await createOne(browser);
    expect((await send("/api/api-keys", bearer(created.key))).status).toBe(200);
    const rotated = (await (await browser.post(`/api/api-keys/${created.id}/rotate`)).json()) as Created;
    expect((await send("/api/api-keys", bearer(created.key))).status).toBe(200);
    expect((await send("/api/api-keys", bearer(rotated.key))).status).toBe(200);
    expect((await send("/api/api-keys", bearer(created.key))).status).toBe(401);
  });

  it("records usage and shows it only to the owner", async () => {
    const { browser } = await signedIn();
    const created = await createOne(browser);
    await send("/api/api-keys", bearer(created.key));
    await Bun.sleep(0);
    const response = await browser.request(`/api/api-keys/${created.id}/usage?limit=1`);
    expect(await response.json()).toMatchObject({ usage: [{ endpoint: "/api/api-keys", method: "GET" }] });
    const other = await signedIn();
    expect((await other.browser.request(`/api/api-keys/${created.id}/usage`)).status).toBe(404);
    expect((await other.browser.post(`/api/api-keys/${created.id}/rotate`)).status).toBe(404);
  });

  it("deletes a key", async () => {
    const { browser } = await signedIn();
    const created = await createOne(browser);
    const response = await browser.request(`/api/api-keys/${created.id}`, "DELETE");
    expect(await response.json()).toEqual({ success: true });
    expect(await keysOf(browser)).toEqual([]);
  });

  it("lets an admin search, revoke and delete any key", async () => {
    const admin = createUser({ role: "admin", twoFactorEnabled: true });
    const { browser } = await signedIn({ role: "admin", twoFactorEnabled: true });
    const owned = createKey(admin, ["read:items"]);
    deps.db.update(tables.apiKey).set({ name: "needle_100%" }).where(eq(tables.apiKey.id, owned.id)).run();
    const found = await browser.request("/api/admin/api-keys?search=needle_100%25&status=active&limit=abc");
    expect(await found.json()).toMatchObject({ apiKeys: [{ id: owned.id }], page: 1, total: 1, totalPages: 1 });
    expect((await browser.post(`/api/admin/api-keys/${owned.id}/revoke`)).status).toBe(200);
    const revoked = await browser.request("/api/admin/api-keys?search=needle_100%25&status=revoked");
    expect(await revoked.json()).toMatchObject({ total: 1 });
    expect((await browser.request(`/api/admin/api-keys/${owned.id}`, "DELETE")).status).toBe(200);
    expect((await browser.request(`/api/admin/api-keys/${owned.id}`, "DELETE")).status).toBe(404);
  });
});
