import { createKey, createUser, deps, send } from "#root/tests/http/gateway-harness.ts";
import { call, person } from "#root/tests/http/orgs-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { auditLog } from "#lib/server/db/tables/index.ts";

type Person = ReturnType<typeof person>;

async function add(who: Person, name: string) {
  const response = await call(who, "POST", "/api/items", { name });
  return ((await response.json()) as { item: { id: string } }).item.id;
}

async function names(who: Person, query = "") {
  const response = await call(who, "GET", `/api/items${query}`);
  const body = (await response.json()) as { items: { name: string }[]; total: number };
  return { names: body.items.map((row) => row.name), total: body.total };
}

describe("items", () => {
  it("creates, filters, sorts, updates and deletes own items", async () => {
    const who = person();
    const created = await call(who, "POST", "/api/items", { name: "beta", description: "text" });
    expect(created.status).toBe(201);
    const { item } = (await created.json()) as { item: Record<string, unknown> & { id: string } };
    expect(Object.keys(item).toSorted()).toEqual(["createdAt", "description", "id", "name", "status", "updatedAt"]);
    await add(who, "alpha");
    await add(who, "100%");
    expect((await names(who, "?sort=name")).names).toEqual(["100%", "alpha", "beta"]);
    expect(await names(who, "?sort=-name&limit=1&page=2")).toEqual({ names: ["alpha"], total: 3 });
    expect((await names(who, "?search=%25")).names).toEqual(["100%"]);
    const patched = await call(who, "PATCH", `/api/items/${item.id}`, { status: "archived" });
    expect(await patched.json()).toMatchObject({ item: { name: "beta", status: "archived", description: "text" } });
    expect((await names(who, "?status=archived")).names).toEqual(["beta"]);
    expect((await call(who, "DELETE", `/api/items/${item.id}`)).status).toBe(204);
    expect((await call(who, "GET", `/api/items/${item.id}`)).status).toBe(404);
    const actions = deps.db.select().from(auditLog).where(eq(auditLog.entityId, item.id)).all();
    expect(actions.map((row) => row.action)).toEqual(["item.create", "item.update", "item.delete"]);
  });

  it("hides other users' items and rejects bad bodies", async () => {
    const id = await add(person(), "private");
    const other = person();
    for (const method of ["GET", "PATCH", "DELETE"]) {
      expect(
        (await call(other, method, `/api/items/${id}`, method === "PATCH" ? { name: "x" } : undefined)).status,
      ).toBe(404);
    }
    expect((await call(other, "POST", "/api/items", { name: " " })).status).toBe(400);
  });

  it("clamps integers that are out of range", async () => {
    const response = await call(person(), "GET", "/api/items?page=-3&limit=1000");
    expect(await response.json()).toMatchObject({ page: 1 });
  });

  it("needs the matching key scope", async () => {
    const userId = createUser();
    const reader = createKey(userId, ["read:items"]);
    const writer = createKey(userId, ["write:items"]);
    const request = (method: string, path: string, authorization: string) =>
      send(path, { method, headers: { authorization, "content-type": "application/json", "content-length": "0" } });
    expect((await send("/api/items")).status).toBe(401);
    expect((await request("GET", "/api/items", reader.authorization)).status).toBe(200);
    expect((await request("POST", "/api/items", reader.authorization)).status).toBe(403);
    expect((await request("DELETE", "/api/items/x", writer.authorization)).status).toBe(403);
  });
});
