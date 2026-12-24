import { and, eq, inArray, isNull } from "drizzle-orm";

import type { PostVersions } from "#lib/domains/blog/contract.ts";
import { purgeBlogCache } from "#lib/server/blog-cache.server.ts";
import { ensureProfileSlug } from "#lib/server/blog/author-slug.ts";
import { transact, type Db } from "#lib/server/db/client.server.ts";
import { blogPost } from "#lib/server/db/tables/index.ts";
import { NotFoundError } from "#lib/server/errors.ts";

import { record } from "./record.server.ts";
import { reindexPosts } from "./reindex.server.ts";

export type PostAction = "archive" | "delete" | "publish" | "restore" | "unpublish";

function changesFor(action: PostAction, publishedAt: Date | null): Partial<typeof blogPost.$inferInsert> {
  const now = new Date();
  const changes: Record<PostAction, Partial<typeof blogPost.$inferInsert>> = {
    archive: { status: "archived" },
    delete: { deletedAt: now },
    publish: { publishedAt: publishedAt ?? now, scheduledAt: null, status: "published" },
    restore: { deletedAt: null },
    unpublish: { status: "draft" },
  };
  return { ...changes[action], updatedAt: now };
}

function findPost(db: Db, id: string, includeTrash: boolean) {
  const post = db
    .select({
      authorId: blogPost.authorId,
      publishedAt: blogPost.publishedAt,
      slug: blogPost.slug,
      status: blogPost.status,
      title: blogPost.title,
      updatedAt: blogPost.updatedAt,
    })
    .from(blogPost)
    .where(and(eq(blogPost.id, id), includeTrash ? undefined : isNull(blogPost.deletedAt)))
    .get();
  if (!post) throw new NotFoundError();
  return post;
}

export async function changePost(db: Db, userId: string, id: string, action: PostAction): Promise<PostVersions> {
  const post = findPost(db, id, action === "restore");
  if (action === "publish" || (action === "restore" && post.status === "published")) {
    await ensureProfileSlug(db, post.authorId);
  }
  const changes = changesFor(action, post.publishedAt);
  const previous = transact(db, (tx) => {
    const current = tx.select({ updatedAt: blogPost.updatedAt }).from(blogPost).where(eq(blogPost.id, id)).get();
    tx.update(blogPost).set(changes).where(eq(blogPost.id, id)).run();
    const metadata = { slug: post.slug, ...(action === "delete" ? { title: post.title } : {}) };
    record(tx, { action: `blog.${action}`, entityId: id, entityType: "blog_post", metadata, userId });
    return current?.updatedAt ?? post.updatedAt;
  });
  purgeBlogCache(post.slug);
  await reindexPosts(db, [id]);
  return { previousUpdatedAt: previous.toISOString(), updatedAt: (changes.updatedAt ?? previous).toISOString() };
}

export async function changePosts(db: Db, userId: string, ids: string[], action: "archive" | "delete") {
  const changed = transact(db, (tx) => {
    const posts = tx
      .update(blogPost)
      .set(changesFor(action, null))
      .where(and(inArray(blogPost.id, ids), isNull(blogPost.deletedAt)))
      .returning({ id: blogPost.id, slug: blogPost.slug, title: blogPost.title })
      .all();
    for (const { id, slug, title } of posts) {
      const metadata = { bulk: true, slug, title };
      record(tx, { action: `blog.${action}`, entityId: id, entityType: "blog_post", metadata, userId });
    }
    return posts;
  });
  if (changed.length === 0) throw new NotFoundError();
  for (const post of changed) purgeBlogCache(post.slug);
  await reindexPosts(
    db,
    changed.map((post) => post.id),
  );
  return changed.length;
}
