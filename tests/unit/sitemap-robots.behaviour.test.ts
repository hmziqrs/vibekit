import { describe, expect, it } from "bun:test";

import site from "#lib/site.ts";
import { GET as llms } from "#src/routes/llms.txt/+server.ts";
import { GET as robots } from "#src/routes/robots.txt/+server.ts";
import { GET as staticSitemap } from "#src/routes/sitemap-0.xml/+server.ts";
import { GET as blogSitemap } from "#src/routes/sitemap-blog.xml/+server.ts";
import { GET as sitemapIndex } from "#src/routes/sitemap-index.xml/+server.ts";
import { blogPost, blogPostTag, blogTag, user } from "#lib/server/db/tables/index.ts";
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
db.insert(blogPostTag).values({ postId: "plain", tagId: "tag" }).run();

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

const locales = (xml: string, path: string) =>
  [...entryOf(xml, path).matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map(([, lang, href]) => `${lang} ${href}`);

const bothLanguages = (path: string) => [
  `en ${site.url}${path}`,
  `ur ${site.url}/ur${path}`,
  `x-default ${site.url}${path}`,
];

describe("robots.txt", () => {
  it("allows every crawler, AI crawlers included, and names the sitemap index", async () => {
    const body = await text(robots);

    expect(body).toStartWith("User-agent: *\nAllow: /\n");
    for (const bot of ["OAI-SearchBot", "Claude-SearchBot", "GPTBot", "ClaudeBot"]) {
      expect(body).toContain(`User-agent: ${bot}\n`);
    }
    expect(body).not.toContain("Disallow: /\n");
    expect(body).toEndWith(`Sitemap: ${site.url}/sitemap-index.xml\n`);
  });

  it.each(["/app", "/admin", "/api", "/ur/app", "/ur/admin", "/ur/api"])("keeps crawlers out of %s", async (root) => {
    const body = await text(robots);

    expect(body).toContain(`Disallow: ${root}$\n`);
    expect(body).toContain(`Disallow: ${root}/\n`);
  });

  it("does not block public addresses that only start like a private one", async () => {
    const body = await text(robots);

    expect(body).not.toContain("Disallow: /app\n");
  });

  it("lists no address it blocks", () => {
    expect(`${pages}${blog}`).not.toMatch(/<loc>[^<]*\.link(\/ur)?\/(app|admin|api)[/<]/);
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
    expect(entryOf(pages, "/")).toContain("<priority>1</priority>");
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
      expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" ');
    }
  });

  it("lists every page in both languages with alternates", () => {
    expect(locales(pages, "/about")).toEqual(bothLanguages("/about"));
    expect(locales(pages, "/ur/about")).toEqual(bothLanguages("/about"));
  });

  it("offers a post in the language it is written in only", () => {
    expect(locales(blog, "/blog/hello-world_123")).toEqual([
      `en ${site.url}/blog/hello-world_123`,
      `x-default ${site.url}/blog/hello-world_123`,
    ]);
    expect(blog).not.toContain("/ur/blog/hello-world_123");
  });

  it("lists a tag at its own page, not at the filtered listing", () => {
    expect(locales(blog, "/blog/tag/dev")).toEqual(bothLanguages("/blog/tag/dev"));
    expect(blog).not.toContain("?tag=");
  });
});

describe("llms.txt", () => {
  it("links every page in the sitemap with its title and description", async () => {
    const body = await text(llms);
    const listed = [...(body.split("\n## Blog")[0] ?? "").matchAll(/^- \[[^\]]+\]\(([^)]+)\): .+$/gm)].map(
      ([, url]) => url,
    );
    const english = [...pages.matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map(([, url]) => url)
      .filter((url) => !url?.startsWith(`${site.url}/ur`));

    expect(body).toStartWith(`# ${site.name}\n`);
    expect(listed).toEqual(english);
  });
});
