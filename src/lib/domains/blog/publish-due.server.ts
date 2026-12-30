import { and, eq, isNotNull, isNull, lte } from "drizzle-orm";

import { clearBlogCache } from "#lib/server/blog-cache.server.ts";
import { ensureProfileSlug } from "#lib/domains/users/service.server.ts";
import { transact, type Db } from "#lib/server/db/client.server.ts";
import { recordAudit } from "#lib/server/audit.ts";
import { blogPost } from "#lib/server/db/tables/index.ts";
import { createLogger } from "#lib/server/logger.ts";
import { indexBlogPost } from "#lib/server/search/indexer.ts";

const logger = createLogger("publish-due");

function publishAndRecord(db: Db, now: Date) {
  return transact(db, (tx) => {
    const posts = tx
      .update(blogPost)
      .set({ publishedAt: now, scheduledAt: null, status: "published", updatedAt: now })
      .where(
        and(
          eq(blogPost.status, "scheduled"),
          isNull(blogPost.deletedAt),
          isNotNull(blogPost.scheduledAt),
          lte(blogPost.scheduledAt, now),
        ),
      )
      .returning({ authorId: blogPost.authorId, id: blogPost.id, slug: blogPost.slug, title: blogPost.title })
      .all();
    for (const { id, slug, title } of posts) {
      const metadata = { reason: "scheduled", slug, title };
      recordAudit(tx, { action: "blog.publish", entityId: id, entityType: "blog_post", metadata, userId: null });
    }
    return posts;
  });
}

export async function publishDue(db: Db, now = new Date()) {
  const published = publishAndRecord(db, now);
  if (published.length === 0) return { published: 0 };
  clearBlogCache();
  await Promise.all(
    published.flatMap((post) => [
      ensureProfileSlug(db, post.authorId),
      indexBlogPost(db, post.id).catch((error: unknown) =>
        logger.error("Search index failed (scheduled publish)", { error }),
      ),
    ]),
  );
  return { posts: published.map((post) => post.slug), published: published.length };
}
