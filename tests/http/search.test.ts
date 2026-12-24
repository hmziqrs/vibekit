import { createKey, createUser, send } from "#root/tests/http/gateway-harness.ts";
import { admin, call } from "#root/tests/http/blog-client.ts";
import { describe, expect, it } from "bun:test";

describe("search routes", () => {
  it("serves public search with a cache header and short queries as empty", async () => {
    const response = await send("/api/search?q=a");
    expect(response.headers.get("cache-control")).toBe("public, max-age=60, stale-while-revalidate=30");
    expect(await response.json()).toEqual({ hits: [], query: "a", total: 0 });
  });

  it("indexes, deletes and reindexes for admins only", async () => {
    const who = admin();
    const document = { content: "c", entityId: "p9", entityType: "page", title: "Fathom" };
    expect(await (await call(who, "POST", "/api/admin/search/index", document)).json()).toEqual({ indexed: true });
    expect(await (await send("/api/search?q=fathom")).json()).toMatchObject({ total: 1 });
    const target = { entityId: "p9", entityType: "page" };
    expect(await (await call(who, "DELETE", "/api/admin/search/index", target)).json()).toEqual({ deleted: true });
    expect(await (await send("/api/search?q=fathom")).json()).toMatchObject({ total: 0 });
    const all = await (await call(who, "POST", "/api/admin/search/reindex", {})).json();
    expect(Object.keys(all as object).toSorted()).toEqual(["blogPosts", "comments", "items", "users"]);
    const one = await (await call(who, "POST", "/api/admin/search/reindex", { entityType: "item" })).json();
    expect(one).toEqual({ item: expect.any(Number) });
    expect((await call(who, "POST", "/api/admin/search/index", {})).status).toBe(400);
  });

  it("refuses a key on the admin routes", async () => {
    const key = createKey(createUser({ role: "admin", twoFactorEnabled: true }), ["admin"]);
    const response = await send("/api/admin/search/reindex", {
      method: "POST",
      headers: { authorization: key.authorization, "content-length": "0" },
    });
    expect(response.status).toBe(403);
  });
});
