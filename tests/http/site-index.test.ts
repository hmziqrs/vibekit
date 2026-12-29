import { admin, createPost } from "#root/tests/http/blog-client.ts";
import { deps } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

import { blogSitemap } from "#lib/domains/site-index/service.server.ts";
import site from "#lib/site.ts";
import { GET as sitemap } from "#src/routes/sitemap-blog.xml/+server.ts";

describe("site index", () => {
  it("lists published posts only", async () => {
    const who = admin();
    const live = await createPost(who, { status: "published" });
    const draft = await createPost(who);
    const slugs = blogSitemap(deps.db).posts.map((post) => post.slug);
    expect(slugs).toContain(live.slug);
    expect(slugs).not.toContain(draft.slug);
  });

  it("leaves out a post whose canonical address is on another site", async () => {
    const post = await createPost(admin(), { status: "published", canonicalUrl: "https://elsewhere.test/original" });
    expect(blogSitemap(deps.db).posts.map(({ slug }) => slug)).not.toContain(post.slug);
  });

  it("serves a published post's one address in the blog sitemap", async () => {
    const who = admin();
    const live = await createPost(who, { status: "published" });
    const draft = await createPost(who);
    const xml = await (await sitemap({ locals: { deps } } as never)).text();
    expect(xml).toContain(`<loc>${site.url}/blog/${live.slug}</loc>`);
    expect(xml).not.toContain(`/ur/blog/${live.slug}`);
    expect(xml).not.toContain(draft.slug);
  });
});
