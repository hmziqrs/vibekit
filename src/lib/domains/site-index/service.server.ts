import { and, desc, eq, isNull } from "drizzle-orm";

import type { BlogSitemap } from "#lib/domains/site-index/contract.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { blogPost, blogTag } from "#lib/server/db/tables/index.ts";

export function blogSitemap(db: Db): BlogSitemap {
  const posts = db
    .select({ publishedAt: blogPost.publishedAt, slug: blogPost.slug, updatedAt: blogPost.updatedAt })
    .from(blogPost)
    .where(and(eq(blogPost.status, "published"), isNull(blogPost.deletedAt), isNull(blogPost.canonicalUrl)))
    .orderBy(desc(blogPost.publishedAt))
    .all();
  const tags = db.select({ slug: blogTag.slug }).from(blogTag).orderBy(blogTag.name).all();
  return { posts, tags };
}
