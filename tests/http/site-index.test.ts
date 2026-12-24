import { admin, createPost } from "#root/tests/http/blog-client.ts";
import { deps } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

import { blogSitemap } from "#lib/domains/site-index/service.server.ts";

describe("site index", () => {
  it("lists published posts only", async () => {
    const who = admin();
    const live = await createPost(who, { status: "published" });
    const draft = await createPost(who);
    const slugs = blogSitemap(deps.db).posts.map((post) => post.slug);
    expect(slugs).toContain(live.slug);
    expect(slugs).not.toContain(draft.slug);
  });
});
