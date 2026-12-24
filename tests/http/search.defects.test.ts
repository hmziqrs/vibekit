import { send } from "#root/tests/http/gateway-harness.ts";
import { admin, call } from "#root/tests/http/blog-client.ts";
import { person } from "#root/tests/http/orgs-client.ts";
import { describe, expect, it } from "bun:test";

interface Hit {
  entityId: string;
  entityType: string;
  href?: string;
}

async function publicHits(term: string): Promise<Hit[]> {
  const response = await send(`/api/search?q=${term}`);
  return ((await response.json()) as { hits: Hit[] }).hits;
}

async function index(entityType: string, term: string, metadata: Record<string, unknown>): Promise<string> {
  const entityId = Bun.randomUUIDv7();
  const document = { content: term, entityId, entityType, metadata, title: term };
  expect((await call(admin(), "POST", "/api/admin/search/index", document)).status).toBe(200);
  return entityId;
}

describe("search result links", () => {
  it.each([
    ["blog_post", "quillpost", { slug: "a b" }, "/blog/a%20b"],
    ["blog_series", "quillseries", { slug: "tides" }, "/blog/series/tides"],
    ["page", "quillpage", { url: "/pricing" }, "/pricing"],
    ["page", "quilloffsite", { url: "//evil.example" }, undefined],
    ["page", "quillbackslash", { url: "/\\evil.example" }, undefined],
    ["page", "quillabsolute", { url: "https://evil.example" }, undefined],
    ["blog_post", "quillslugless", {}, undefined],
  ])("links a %s result (%s)", async (entityType, term, metadata, href) => {
    await index(entityType, term, metadata);

    const [hit] = await publicHits(term);

    expect(hit?.href).toBe(href);
  });
});

describe("searching your own items", () => {
  it("finds yours and none of anyone else's, in the app and in public search", async () => {
    const mine = person();
    const theirs = person();
    for (const who of [mine, theirs]) {
      expect((await call(who, "POST", "/api/items", { name: `Gannet ${who.id}` })).status).toBe(201);
    }

    const response = await call(mine, "GET", "/api/items?search=Gannet");
    const found = (await response.json()) as { items: { name: string }[]; total: number };

    expect(found.items.map((item) => item.name)).toEqual([`Gannet ${mine.id}`]);
    expect(found.total).toBe(1);
    expect(await publicHits("Gannet")).toEqual([]);
  });
});
