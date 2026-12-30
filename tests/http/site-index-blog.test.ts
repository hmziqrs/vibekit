import { admin, createPost } from "#root/tests/http/blog-client.ts";
import { createUser, deps } from "#root/tests/http/gateway-harness.ts";
import { serializeJsonLd } from "@hmziqrs/brand-core/structured-data";
import { isHttpError } from "@sveltejs/kit";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "bun:test";

import { blogCard } from "#lib/domains/site-index/blog-cards.server.ts";
import { createCardCache } from "#lib/domains/site-index/og.server.ts";
import { getLocale, overwriteGetLocale } from "#lib/paraglide/runtime.js";
import {
  blogPost,
  blogPostSeries,
  blogPostTag,
  blogSection,
  blogSeries,
  blogTag,
  user,
} from "#lib/server/db/tables/index.ts";
import site from "#lib/site.ts";
import { load as authorLoad } from "#src/routes/(blog)/blog/author/[slug]/+page.server.ts";
import { load as postLoad } from "#src/routes/(blog)/blog/[slug]/+page.server.ts";
import { GET as llms } from "#src/routes/llms.txt/+server.ts";
import { GET as card } from "#src/routes/og/blog/[...card]/+server.ts";
import { GET as sitemap } from "#src/routes/sitemap-blog.xml/+server.ts";

type Handler = (event: never) => Response | Promise<Response>;

const serveCard: Handler = card;
const locals = { deps };
const text = async (handler: (event: never) => Response | Promise<Response>) =>
  (await handler({ locals } as never)).text();

async function cardStatus(path: string): Promise<number> {
  try {
    return (await serveCard({ locals, params: { card: `${path}.png` } } as never)).status;
  } catch (error) {
    if (isHttpError(error)) return error.status;
    throw error;
  }
}

async function taxonomy(status: "published" | "draft") {
  const who = admin();
  const post = await createPost(who, { status, excerpt: "Tide\n\ntables" });
  const key = Bun.randomUUIDv7();
  const names = { tag: `tag-${key}`, section: `section-${key}`, series: `series-${key}` };
  deps.db.insert(blogTag).values({ id: names.tag, name: "Tides", slug: names.tag }).run();
  deps.db.insert(blogSection).values({ id: names.section, name: "Harbour", slug: names.section }).run();
  deps.db.insert(blogSeries).values({ id: names.series, name: "Charts", slug: names.series }).run();
  deps.db.insert(blogPostTag).values({ postId: post.id, tagId: names.tag }).run();
  deps.db.insert(blogPostSeries).values({ postId: post.id, seriesId: names.series }).run();
  deps.db.update(blogPost).set({ sectionId: names.section }).where(eq(blogPost.id, post.id)).run();
  const author = deps.db.select().from(user).where(eq(user.id, who.id)).get();
  return { ...names, who, post, handle: author?.profileSlug ?? who.id };
}

describe("blog listing pages in the sitemap", () => {
  it("lists tags, sections, series and authors that have a published post", async () => {
    const made = await taxonomy("published");
    const xml = await text(sitemap);
    for (const path of [
      `tag/${made.tag}`,
      `section/${made.section}`,
      `series/${made.series}`,
      `author/${made.handle}`,
    ]) {
      expect(xml).toContain(`<loc>${site.url}/blog/${path}</loc>`);
    }
  });

  it("leaves out listings with only a draft, and authors who are not active", async () => {
    const empty = await taxonomy("draft");
    const suspended = await taxonomy("published");
    deps.db.update(user).set({ status: "suspended" }).where(eq(user.id, suspended.who.id)).run();
    const xml = await text(sitemap);
    for (const path of [
      `tag/${empty.tag}`,
      `section/${empty.section}`,
      `series/${empty.series}`,
      `author/${empty.handle}`,
      `author/${suspended.handle}`,
    ]) {
      expect(xml).not.toContain(`/blog/${path}<`);
    }
  });
});

describe("llms.txt", () => {
  it("lists published posts with their excerpt on one line", async () => {
    const live = await createPost(admin(), { status: "published", excerpt: "Tide\n\ntables" });
    const draft = await createPost(admin());
    const body = await text(llms);
    expect(body).toContain("## Blog");
    expect(body).toContain(`(${site.url}/blog/${live.slug}): Tide tables`);
    expect(body).not.toContain(draft.slug);
  });
});

describe("blog social cards", () => {
  it("draws a card for a published post and each listing page", async () => {
    const made = await taxonomy("published");
    const response = await serveCard({ locals, params: { card: `${made.post.slug}.png` } } as never);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe("public, max-age=86400, stale-while-revalidate=604800");
    const png = new DataView(await response.arrayBuffer());
    expect([png.getUint32(16), png.getUint32(20)]).toEqual([1200, 630]);
    for (const path of [
      `tag/${made.tag}`,
      `section/${made.section}`,
      `series/${made.series}`,
      `author/${made.handle}`,
    ]) {
      expect(await cardStatus(path)).toBe(200);
    }
  });

  it("answers 404 for drafts, unknown slugs and inactive authors", async () => {
    const draft = await createPost(admin());
    const suspended = createUser({ status: "suspended" });
    for (const path of [draft.slug, "nothing", "tag/nothing", "section/nothing", "series/nothing", "tag/a/b"]) {
      expect(await cardStatus(path)).toBe(404);
    }
    expect(await cardStatus(`author/${suspended}`)).toBe(404);
    const live = await createPost(admin(), { status: "published" });
    await expect(serveCard({ locals, params: { card: live.slug } } as never)).rejects.toMatchObject({ status: 404 });
  });

  it("draws an Urdu listing card for an Urdu address", async () => {
    const made = await taxonomy("published");
    const path = `tag/${made.tag}`;
    const listing = blogCard(deps.db, path, "ur");
    expect(listing?.path).toBe(`/ur/blog/${path}`);
    expect(listing?.description).toMatch(/\p{Script=Arabic}/u);
    const drawn = async () => (await serveCard({ locals, params: { card: `${path}.png` } } as never)).bytes();
    const english = await drawn();
    const original = getLocale;
    overwriteGetLocale(() => "ur");
    const urdu = await drawn().finally(() => overwriteGetLocale(original));
    expect(urdu).not.toEqual(english);
  });

  it("shares one render between concurrent requests and forgets the oldest card", async () => {
    const drawn: string[] = [];
    const cached = createCardCache((entry) => {
      drawn.push(entry.title ?? "");
      return Promise.resolve(Buffer.from(entry.title ?? ""));
    }, 2);
    const entry = (title: string) => ({ title, path: "/blog/x" });
    await Promise.all([cached(entry("a")), cached(entry("a"))]);
    await cached(entry("b"));
    await cached(entry("a"));
    await cached(entry("c"));
    await cached(entry("a"));
    await cached(entry("b"));
    expect(drawn).toEqual(["a", "b", "c", "b"]);
  });

  it("renders again after a failed render", async () => {
    let attempts = 0;
    const cached = createCardCache(() => {
      attempts++;
      return attempts === 1 ? Promise.reject(new Error("no fonts")) : Promise.resolve(Buffer.from("ok"));
    }, 2);
    await expect(cached({ title: "a" })).rejects.toThrow("no fonts");
    expect((await cached({ title: "a" })).toString()).toBe("ok");
  });
});

describe("blog page heads", () => {
  it("gives a coverless post its own card and describes it as a BlogPosting", async () => {
    const who = admin();
    const post = await createPost(who, { status: "published", title: "</script><b>Tides" });
    const data = (await postLoad({
      locals,
      params: { slug: post.slug },
      url: new URL(`${site.url}/blog/${post.slug}`),
    } as never)) as { head: { image: { src: string }; structuredData: { "@graph": Record<string, unknown>[] } } };
    expect(data.head.image.src).toBe(`/og/blog/${post.slug}.png`);
    const [posting, crumbs] = data.head.structuredData["@graph"];
    expect(posting).toMatchObject({
      "@type": "BlogPosting",
      headline: "</script><b>Tides",
      url: `${site.url}/blog/${post.slug}`,
      image: `${site.url}/og/blog/${post.slug}.png`,
    });
    expect(crumbs).toMatchObject({ "@type": "BreadcrumbList" });
    expect(serializeJsonLd(data.head.structuredData)).not.toContain("<");
  });

  it("keeps the post's own cover as its card", async () => {
    const post = await createPost(admin(), { status: "published", coverImageUrl: "/cdn/blog/cover.png" });
    const data = (await postLoad({
      locals,
      params: { slug: post.slug },
      url: new URL(`${site.url}/blog/${post.slug}`),
    } as never)) as { head: { image: { src: string } } };
    expect(data.head.image.src).toBe("/cdn/blog/cover.png");
  });

  it("points an author page at the author's card", async () => {
    const made = await taxonomy("published");
    const data = (await authorLoad({
      locals,
      params: { slug: made.handle },
      url: new URL(`${site.url}/blog/author/${made.handle}`),
    } as never)) as { head: { image: { src: string } } };
    expect(data.head.image.src).toBe(`/og/blog/author/${made.handle}.png`);
  });
});
