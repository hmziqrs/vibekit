import { createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { searchContent, user } from "#lib/server/db/tables/index.ts";

const types = ["blog_post", "user", "item", "comment", "page"];
deps.db
  .insert(searchContent)
  .values(types.map((entityType) => ({ entityType, entityId: entityType, title: "Kestrel", content: "" })))
  .run();

async function search(query: string, peer: string) {
  const response = await send(`/api/search?${query}`, {}, { peer });
  const body = (await response.json()) as { hits: { entityType: string }[] };
  return { status: response.status, found: body.hits?.map((hit) => hit.entityType).toSorted() };
}

describe("public search privacy", () => {
  it("never returns private types when no types are requested", async () => {
    const { found } = await search("q=kestrel", "203.0.113.31");

    expect(found).toContain("blog_post");
    expect(found).toContain("page");
    for (const type of ["user", "item", "comment"]) expect(found).not.toContain(type);
  });

  it("drops private types that the caller asks for", async () => {
    expect((await search("q=kestrel&types=blog_post,user,comment", "203.0.113.32")).found).toEqual(["blog_post"]);
    expect((await search("q=kestrel&types=user", "203.0.113.32")).found).toEqual([]);
  });
});

describe("rate limits", () => {
  it("allows 30 public searches a minute from one address", async () => {
    const statuses: number[] = [];
    for (let index = 0; index < 31; index++) statuses.push((await search("q=kestrel", "203.0.113.33")).status);

    expect(statuses.slice(0, 30).every((status) => status === 200)).toBe(true);
    expect(statuses[30]).toBe(429);
  });

  it("allows 3 account deletion requests an hour", async () => {
    const peer = "203.0.113.34";
    const userId = createUser();
    const statuses: number[] = [];
    for (let index = 0; index < 4; index++) {
      deps.db.update(user).set({ status: "active", deletedAt: null }).where(eq(user.id, userId)).run();
      const cookie = sessionCookie(userId);
      const response = await send(
        "/api/account",
        { method: "DELETE", headers: { cookie, origin: ORIGIN, "content-length": "0" } },
        { peer },
      );
      statuses.push(response.status);
    }

    expect(statuses).toEqual([200, 200, 200, 429]);
  });
});
