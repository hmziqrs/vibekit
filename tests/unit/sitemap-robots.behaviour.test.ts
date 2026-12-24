import { describe, expect, it } from "bun:test";

import site from "#lib/site.ts";
import { GET as robots } from "#src/routes/robots.txt/+server.ts";
import { GET as staticSitemap } from "#src/routes/sitemap-0.xml/+server.ts";
import { GET as blogSitemap } from "#src/routes/sitemap-blog.xml/+server.ts";
import { GET as sitemapIndex } from "#src/routes/sitemap-index.xml/+server.ts";
import { blogPost, blogTag, user } from "#lib/server/db/tables/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const db = createTestDb();
db.insert(user).values({ id: "author", name: "Author", email: "author@example.test" }).run();
db.insert(blogPost)
  .values({
    id: "post",
    authorId: "author",
    title: "Post",
    slug: "a&b<c>\"d'e",
    contentBody: "x",
    status: "published",
    publishedAt: new Date("2024-01-15T00:00:00Z"),
    updatedAt: new Date("2024-01-15T00:00:00Z"),
  })
  .run();
db.insert(blogPost)
  .values({
    id: "plain",
    authorId: "author",
    title: "Plain",
    slug: "hello-world_123",
    contentBody: "x",
    status: "published",
  })
  .run();
db.insert(blogTag).values({ id: "tag", name: "Dev", slug: "dev" }).run();

const event = { locals: { deps: { db } } } as never;
const text = async (handler: (input: never) => Response | Promise<Response>) => (await handler(event)).text();

const blog = await text(blogSitemap);
const pages = await text(staticSitemap);

const entryOf = (xml: string, path: string) =>
  xml.split("<url>").find((part) => part.includes(`<loc>${site.url}${path}</loc>`)) ?? "";

describe("sitemap xml escaping", () => {
  it.each([
    ["ampersands", "a&amp;"],
    ["opening angle brackets", "&lt;c"],
    ["closing angle brackets", "c&gt;"],
    ["double quotes", "&quot;d"],
    ["single quotes", "&apos;e"],
    ["all special characters together", "a&amp;b&lt;c&gt;&quot;d&apos;e"],
  ])("escapes %s in a post address", (_case, escaped) => {
    expect(blog).toContain(escaped);
  });

  it("leaves a plain slug unchanged", () => {
    expect(blog).toContain(`<loc>${site.url}/blog/hello-world_123</loc>`);
  });
});

describe("robots.txt", () => {
  it("allows every crawler and names the sitemap index", async () => {
    expect(await text(robots as never)).toBe(
      "User-agent: *\nAllow: /\n\nSitemap: https://vibekit.link/sitemap-index.xml\n",
    );
  });

  it("is indexed by a sitemap that names both sitemaps", async () => {
    const index = await text(sitemapIndex);

    expect(index).toContain(`<loc>${site.url}/sitemap-0.xml</loc>`);
    expect(index).toContain(`<loc>${site.url}/sitemap-blog.xml</loc>`);
  });
});

describe("static sitemap", () => {
  it("includes all public pages", () => {
    for (const path of ["/", "/features", "/pricing", "/about", "/contact", "/privacy", "/terms", "/blog"]) {
      expect(entryOf(pages, path)).not.toBe("");
    }
  });

  it("gives the home page the highest priority", () => {
    expect(entryOf(pages, "/")).toContain("<priority>1.0</priority>");
  });

  it("gives the blog listing the second highest priority", () => {
    expect(entryOf(pages, "/blog")).toContain("<priority>0.9</priority>");
  });

  it("describes a static page", () => {
    const entry = entryOf(pages, "/about");

    expect(entry).toContain("<changefreq>monthly</changefreq>");
    expect(entry).toContain("<priority>0.5</priority>");
  });

  it("describes a blog post with its last change", () => {
    const entry = entryOf(blog, "/blog/a&amp;b&lt;c&gt;&quot;d&apos;e");

    expect(entry).toContain("<lastmod>2024-01-15T00:00:00.000Z</lastmod>");
    expect(entry).toContain("<priority>0.7</priority>");
  });

  it("wraps entries in a namespaced urlset", () => {
    for (const xml of [pages, blog]) {
      expect(xml).toStartWith('<?xml version="1.0" encoding="UTF-8"?>');
      expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    }
  });
});
