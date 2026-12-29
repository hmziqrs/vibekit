import { createKey, createUser, deps, send } from "#root/tests/http/gateway-harness.ts";
import { call, signedIn } from "#root/tests/http/mail-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { job } from "#lib/server/db/tables/index.ts";
import { createNotification } from "#lib/domains/notifications/notify.server.ts";

const ROOT = "/api/notifications";

type Listed = { total: number; page: number; limit: number; notifications: { id: string; link: string | null }[] };

async function listed(cookie: string, query = "") {
  return (await (await call("GET", `${ROOT}${query}`, { cookie })).json()) as Listed;
}

describe("notifications", () => {
  it("lists, changes and deletes only the caller's rows", async () => {
    const owner = signedIn();
    const other = signedIn();
    await createNotification(deps.db, { userId: owner.id, title: "One", link: "/app" });
    await createNotification(deps.db, { userId: owner.id, title: "Two" });
    const page = await listed(owner.cookie);
    expect(page).toMatchObject({ total: 2, page: 1, limit: 20 });
    const id = page.notifications[0]?.id ?? "";
    expect((await call("PATCH", `${ROOT}/${id}/read`, other)).status).toBe(404);
    expect((await call("DELETE", `${ROOT}/${id}`, other)).status).toBe(404);
    expect((await call("PATCH", `${ROOT}/${id}/read`, owner)).status).toBe(200);
    expect(await (await call("GET", `${ROOT}/unread-count`, owner)).json()).toEqual({ count: 1 });
    await call("PATCH", `${ROOT}/${id}/archive`, owner);
    expect((await listed(owner.cookie, "?archived=true")).total).toBe(1);
    await call("PATCH", `${ROOT}/${id}/unarchive`, owner);
    await call("PATCH", `${ROOT}/read-all`, owner);
    expect((await listed(owner.cookie, "?read=unread")).total).toBe(0);
    const bulk = (body?: unknown) => call("POST", `${ROOT}/bulk-delete`, { cookie: owner.cookie, body });
    expect(await (await bulk()).json()).toEqual({ deleted: 0 });
    expect(await (await bulk({ ids: [id] })).json()).toEqual({ deleted: 1 });
    expect(await (await bulk({})).json()).toEqual({ deleted: "all" });
    expect((await listed(owner.cookie)).total).toBe(0);
  });

  it("queues integration dispatch with each notification", async () => {
    const owner = createUser();
    await createNotification(deps.db, { userId: owner, title: "Queued" });
    const payloads = deps.db.select().from(job).where(eq(job.name, "integration.dispatch")).all();
    expect(payloads.map((row) => row.payload)).toContainEqual({ userId: owner, message: { title: "Queued" } });
  });

  it("stores preferences and honours a muted type", async () => {
    const owner = signedIn();
    const path = `${ROOT}/preferences`;
    const body = { channel: "in_app", enabled: false, type: "comment" };
    expect((await call("PATCH", path, { cookie: owner.cookie, body })).status).toBe(200);
    expect((await call("PATCH", path, { cookie: owner.cookie, body: {} })).status).toBe(400);
    expect(await (await call("GET", path, owner)).json()).toEqual({ preferences: [body] });
    await createNotification(deps.db, { userId: owner.id, title: "Muted", entityType: "comment" });
    expect((await listed(owner.cookie)).total).toBe(0);
  });

  it("manages push subscriptions", async () => {
    const owner = signedIn();
    const body = { auth: "auth", endpoint: "https://push.example/mine", p256dh: "key" };
    expect((await call("POST", "/api/push/subscribe", { cookie: owner.cookie, body })).status).toBe(201);
    const list = (await (await call("GET", "/api/push/subscriptions", owner)).json()) as {
      subscriptions: object[];
    };
    expect(Object.keys(list.subscriptions[0] ?? {}).toSorted()).toEqual(["createdAt", "endpoint", "id"]);
    const remove = (cookie: string) =>
      call("POST", "/api/push/unsubscribe", { cookie, body: { endpoint: body.endpoint } });
    expect((await remove(signedIn().cookie)).status).toBe(404);
    expect((await remove(owner.cookie)).status).toBe(200);
    expect((await call("POST", "/api/push/test", owner)).status).toBe(400);
  });

  it("denies anonymous callers and keys without the admin scope", async () => {
    expect((await send(ROOT)).status).toBe(401);
    const { authorization } = createKey(createUser(), ["read:items"]);
    expect((await send(ROOT, { headers: { authorization } })).status).toBe(403);
  });
});
