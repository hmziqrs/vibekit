import { and, desc, eq, inArray, isNull } from "drizzle-orm";

import { blog_description } from "#lib/paraglide/messages/blog_description.js";
import { blog_site_title } from "#lib/paraglide/messages/blog_site_title.js";
import { getLocale } from "#lib/paraglide/runtime.js";
import { serveBlogCached } from "#lib/server/blog-cache.server.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { blogPost, blogPostTag, blogTag } from "#lib/server/db/tables/index.ts";

import type { RequestHandler } from "./$types";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function tagNames(db: Db, postIds: string[]): Map<string, string[]> {
  const names = new Map<string, string[]>();
  const rows = db
    .select({ name: blogTag.name, postId: blogPostTag.postId })
    .from(blogPostTag)
    .innerJoin(blogTag, eq(blogPostTag.tagId, blogTag.id))
    .where(inArray(blogPostTag.postId, postIds))
    .all();
  for (const { name, postId } of rows) names.set(postId, [...(names.get(postId) ?? []), name]);
  return names;
}

function feedItem(
  origin: string,
  post: { slug: string; title: string; excerpt: string | null; publishedAt: Date | null },
  tags: string[],
): string {
  const categories = tags.map((name) => `    <category>${escapeXml(name)}</category>`).join("\n");
  const link = `${origin}/blog/${escapeXml(post.slug)}`;
  return `  <item>
    <title>${escapeXml(post.title)}</title>
    <link>${link}</link>
    <guid isPermaLink="true">${link}</guid>
    <pubDate>${(post.publishedAt ?? new Date()).toUTCString()}</pubDate>
    <description>${escapeXml(post.excerpt ?? "")}</description>
${categories}
  </item>`;
}

function renderFeed(db: Db, origin: string): Response {
  const posts = db
    .select({
      excerpt: blogPost.excerpt,
      id: blogPost.id,
      publishedAt: blogPost.publishedAt,
      slug: blogPost.slug,
      title: blogPost.title,
    })
    .from(blogPost)
    .where(and(eq(blogPost.status, "published"), isNull(blogPost.deletedAt)))
    .orderBy(desc(blogPost.publishedAt))
    .limit(25)
    .all();
  const tags = tagNames(
    db,
    posts.map((post) => post.id),
  );

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(blog_site_title({}, { locale: "en" }))}</title>
    <link>${origin}/blog</link>
    <description>${escapeXml(blog_description({}, { locale: "en" }))}</description>
    <language>en</language>
    <atom:link href="${origin}/blog/feed.xml" rel="self" type="application/rss+xml" />
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${posts.map((post) => feedItem(origin, post, tags.get(post.id) ?? [])).join("\n")}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Cache-Control": "public, max-age=300, stale-while-revalidate=60",
      "Content-Type": "application/xml; charset=utf-8",
    },
  });
}

export const GET: RequestHandler = ({ locals, request, url }) =>
  serveBlogCached(request, getLocale(), () => Promise.resolve(renderFeed(locals.deps.db, url.origin)));
