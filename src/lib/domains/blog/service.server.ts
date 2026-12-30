import { and, desc, eq, inArray, isNull, sql, type SQL, isNotNull, lt } from "drizzle-orm";

import { dbCount } from "#lib/server/db/helpers.server.ts";
import { type Db, type Transaction, transact } from "#lib/server/db/client.server.ts";
import { blogPost, blogPostTag, blogTag } from "#lib/server/db/tables/index.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import type { SearchAdapter } from "#lib/server/search/types.ts";

export { publishDue } from "./publish-due.server.ts";

const PAGE_SIZE = 10;
const SNIPPET_LENGTH = 150;

const published = and(eq(blogPost.status, "published"), isNull(blogPost.deletedAt));

function postRows(db: Db, where: SQL | undefined) {
  return db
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
    .orderBy(desc(blogPost.publishedAt));
}

async function findPosts(deps: Deps, input: { q: string | null; tag: string | null; offset: number }) {
  const { db, search } = deps;
  if (input.q && input.q.length >= 2) {
    const found = await search.search(input.q, { entityTypes: ["blog_post"], limit: PAGE_SIZE, offset: input.offset });
    const ids = found.hits.map((hit) => hit.entityId);
    if (ids.length === 0) return { posts: [], total: 0 };
    return { posts: postRows(db, and(inArray(blogPost.id, ids), published)).all(), total: found.total };
  }
  let where = published;
  if (input.tag) {
    const tagged = db
      .select({ postId: blogPostTag.postId })
      .from(blogPostTag)
      .innerJoin(blogTag, eq(blogPostTag.tagId, blogTag.id))
      .where(eq(blogTag.slug, input.tag));
    where = and(published, inArray(blogPost.id, tagged));
  }
  const posts = postRows(db, where).limit(PAGE_SIZE).offset(input.offset).all();
  return { posts, total: await dbCount(db, blogPost, where) };
}

export async function loadBlogIndex(deps: Deps, input: { q: string | null; tag: string | null; page: number }) {
  const { q, tag, page } = input;
  const { posts, total } = await findPosts(deps, { q, tag, offset: (page - 1) * PAGE_SIZE });
  const tags = deps.db.select({ name: blogTag.name, slug: blogTag.slug }).from(blogTag).orderBy(blogTag.name).all();
  return { page, posts, q, tag, tags, total };
}

function matchSnippet(content: string, query: string): string | null {
  if (!content) return null;
  const at = content.toLowerCase().indexOf(query.toLowerCase());
  if (at === -1) return content.slice(0, SNIPPET_LENGTH);
  const start = Math.max(0, Math.min(at - Math.floor(SNIPPET_LENGTH / 2), content.length - SNIPPET_LENGTH));
  const end = Math.min(content.length, start + SNIPPET_LENGTH);
  return `${start > 0 ? "..." : ""}${content.slice(start, end)}${end < content.length ? "..." : ""}`;
}

export async function searchBlog(search: SearchAdapter, q: string) {
  if (q.length < 2) return [];
  const { hits } = await search.search(q, { entityTypes: ["blog_post"], limit: 10 });
  return hits.map((hit) => ({
    id: hit.entityId,
    matchSnippet: matchSnippet(hit.content, q),
    slug: typeof hit.metadata?.["slug"] === "string" ? hit.metadata["slug"] : "",
    title: hit.title,
  }));
}

export function countPostView(tx: Transaction, postId: string): void {
  tx.update(blogPost)
    .set({ viewCount: sql`${blogPost.viewCount} + 1` })
    .where(eq(blogPost.id, postId))
    .run();
}

export function purgeDeletedPosts(db: Db, cutoff: Date): number {
  return transact(db, (tx) =>
    tx
      .delete(blogPost)
      .where(and(isNotNull(blogPost.deletedAt), lt(blogPost.deletedAt, cutoff)))
      .returning({ id: blogPost.id })
      .all(),
  ).length;
}
