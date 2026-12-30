import { and, desc, eq, isNull } from "drizzle-orm";

import type { BlogSitemap } from "#lib/domains/site-index/contract.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import {
  blogPost,
  blogPostSeries,
  blogPostTag,
  blogSection,
  blogSeries,
  blogTag,
  user,
} from "#lib/server/db/tables/index.ts";

const published = and(eq(blogPost.status, "published"), isNull(blogPost.deletedAt));

function listedTags(db: Db) {
  return db
    .selectDistinct({ slug: blogTag.slug })
    .from(blogTag)
    .innerJoin(blogPostTag, eq(blogPostTag.tagId, blogTag.id))
    .innerJoin(blogPost, eq(blogPost.id, blogPostTag.postId))
    .where(published)
    .orderBy(blogTag.slug)
    .all();
}

function listedSections(db: Db) {
  return db
    .selectDistinct({ slug: blogSection.slug })
    .from(blogSection)
    .innerJoin(blogPost, eq(blogPost.sectionId, blogSection.id))
    .where(published)
    .orderBy(blogSection.slug)
    .all();
}

function listedSeries(db: Db) {
  return db
    .selectDistinct({ slug: blogSeries.slug })
    .from(blogSeries)
    .innerJoin(blogPostSeries, eq(blogPostSeries.seriesId, blogSeries.id))
    .innerJoin(blogPost, eq(blogPost.id, blogPostSeries.postId))
    .where(published)
    .orderBy(blogSeries.slug)
    .all();
}

function listedAuthors(db: Db) {
  return db
    .selectDistinct({ id: user.id, profileSlug: user.profileSlug })
    .from(user)
    .innerJoin(blogPost, eq(blogPost.authorId, user.id))
    .where(and(published, eq(user.status, "active")))
    .orderBy(user.id)
    .all()
    .map(({ id, profileSlug }) => ({ handle: profileSlug ?? id }));
}

export function blogSitemap(db: Db): BlogSitemap {
  const posts = db
    .select({ publishedAt: blogPost.publishedAt, slug: blogPost.slug, updatedAt: blogPost.updatedAt })
    .from(blogPost)
    .where(and(published, isNull(blogPost.canonicalUrl)))
    .orderBy(desc(blogPost.publishedAt))
    .all();
  return {
    posts,
    tags: listedTags(db),
    sections: listedSections(db),
    series: listedSeries(db),
    authors: listedAuthors(db),
  };
}

export function publishedPostLinks(db: Db) {
  return db
    .select({ excerpt: blogPost.excerpt, slug: blogPost.slug, title: blogPost.title })
    .from(blogPost)
    .where(published)
    .orderBy(desc(blogPost.publishedAt))
    .all();
}
