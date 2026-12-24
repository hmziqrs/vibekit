import { and, desc, eq } from "drizzle-orm";

import { purgeBlogCache } from "#lib/server/blog-cache.server.ts";
import { transact, type Db } from "#lib/server/db/client.server.ts";
import { blogPost, blogPostRevision } from "#lib/server/db/tables/index.ts";
import { NotFoundError } from "#lib/server/errors.ts";
import { uuid } from "#lib/server/uuid.ts";

import { livePost } from "./posts.server.ts";
import { record } from "./record.server.ts";
import { reindexPosts } from "./reindex.server.ts";

const PAGE_SIZE = 20;

export function listRevisions(db: Db, postId: string, page: number) {
  return db
    .select({
      authorId: blogPostRevision.authorId,
      changeDescription: blogPostRevision.changeDescription,
      createdAt: blogPostRevision.createdAt,
      id: blogPostRevision.id,
      title: blogPostRevision.title,
    })
    .from(blogPostRevision)
    .where(eq(blogPostRevision.postId, postId))
    .orderBy(desc(blogPostRevision.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)
    .all();
}

export async function restoreRevision(db: Db, userId: string, postId: string, revisionId: string): Promise<void> {
  const slug = transact(db, (tx) => {
    const revision = tx
      .select()
      .from(blogPostRevision)
      .where(and(eq(blogPostRevision.id, revisionId), eq(blogPostRevision.postId, postId)))
      .get();
    if (!revision) throw new NotFoundError("Revision not found");
    const current = livePost(tx, postId);
    tx.insert(blogPostRevision)
      .values({
        authorId: userId,
        changeDescription: "Auto-snapshot before restore",
        contentBody: current.contentBody,
        excerpt: current.excerpt,
        id: uuid(),
        postId,
        title: current.title,
      })
      .run();
    const { contentBody, excerpt, title } = revision;
    tx.update(blogPost)
      .set({ contentBody, excerpt, title, updatedAt: new Date() })
      .where(eq(blogPost.id, postId))
      .run();
    const metadata = { revisionId, slug: current.slug, title };
    record(tx, { action: "blog.revision_restore", entityId: postId, entityType: "blog_post", metadata, userId });
    return current.slug;
  });
  purgeBlogCache(slug);
  await reindexPosts(db, [postId]);
}
