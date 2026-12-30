import { and, desc, eq, isNull, type SQL } from "drizzle-orm";

import { bodyText } from "#lib/post-body.ts";
import { estimateReadingTime } from "#lib/reading-time.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { dbCount } from "#lib/server/db/helpers.server.ts";
import { blogPost } from "#lib/server/db/tables/index.ts";

const PAGE_SIZE = 10;

export const published = and(eq(blogPost.status, "published"), isNull(blogPost.deletedAt));

export function publishedPost(db: Db, slug: string) {
  return db
    .select({
      contentBody: blogPost.contentBody,
      excerpt: blogPost.excerpt,
      slug: blogPost.slug,
      title: blogPost.title,
    })
    .from(blogPost)
    .where(and(eq(blogPost.slug, slug), published))
    .get();
}

export function pageNumber(url: URL): number {
  const page = Number(url.searchParams.get("page") ?? "1");
  return Number.isInteger(page) && page > 0 ? page : 1;
}

export function withReadingTime<T extends { contentBody: string | null }>(posts: T[]) {
  return posts.map(({ contentBody, ...post }) => ({
    ...post,
    readingTime: estimateReadingTime(bodyText(contentBody)),
  }));
}

export async function postPage(db: Db, filter: SQL, page: number) {
  const where = and(published, filter);
  const rows = db
    .select({
      contentBody: blogPost.contentBody,
      coverImageUrl: blogPost.coverImageUrl,
      createdAt: blogPost.createdAt,
      excerpt: blogPost.excerpt,
      id: blogPost.id,
      publishedAt: blogPost.publishedAt,
      slug: blogPost.slug,
      title: blogPost.title,
    })
    .from(blogPost)
    .where(where)
    .orderBy(desc(blogPost.publishedAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)
    .all();
  return { posts: withReadingTime(rows), total: await dbCount(db, blogPost, where) };
}
