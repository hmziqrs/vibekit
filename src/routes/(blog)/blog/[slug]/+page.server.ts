import { ogPathFor } from "@hmziqrs/brand-core/og";
import { error, redirect } from "@sveltejs/kit";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";

import { postStructuredData } from "#lib/domains/site-index/structured-data.ts";
import { renderPost } from "#lib/markdown.ts";
import { estimateReadingTime } from "#lib/reading-time.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { localizeHref } from "#lib/paraglide/runtime.js";
import {
  blogPost,
  blogPostRevision,
  blogPostSeries,
  blogPostSlugHistory,
  blogPostTag,
  blogSection,
  blogSeries,
  blogTag,
  user,
} from "#lib/server/db/tables/index.ts";
import { pageHead, twinLinks } from "#src/routes/(public)/head.ts";
import { published } from "#src/routes/(blog)/blog/queries.server.ts";

import type { PageServerLoad } from "./$types";

function relatedTo(db: Db, postId: string, tagIds: string[]) {
  if (tagIds.length === 0) return [];
  return db
    .select({
      coverImageUrl: blogPost.coverImageUrl,
      createdAt: blogPost.createdAt,
      excerpt: blogPost.excerpt,
      publishedAt: blogPost.publishedAt,
      slug: blogPost.slug,
      title: blogPost.title,
    })
    .from(blogPost)
    .innerJoin(blogPostTag, eq(blogPost.id, blogPostTag.postId))
    .where(and(published, ne(blogPost.id, postId), inArray(blogPostTag.tagId, tagIds)))
    .groupBy(blogPost.id)
    .orderBy(desc(sql<number>`count(*)`))
    .limit(3)
    .all();
}

function seriesOf(db: Db, postId: string) {
  const series = db
    .select({ description: blogSeries.description, id: blogSeries.id, name: blogSeries.name, slug: blogSeries.slug })
    .from(blogPostSeries)
    .innerJoin(blogSeries, eq(blogPostSeries.seriesId, blogSeries.id))
    .where(eq(blogPostSeries.postId, postId))
    .all();
  if (series.length === 0) return [];
  const ids = series.map(({ id }) => id);
  const members = db
    .select({ seriesId: blogPostSeries.seriesId, slug: blogPost.slug, title: blogPost.title })
    .from(blogPostSeries)
    .innerJoin(blogPost, eq(blogPostSeries.postId, blogPost.id))
    .where(and(inArray(blogPostSeries.seriesId, ids), published))
    .orderBy(asc(blogPostSeries.sortOrder))
    .all();
  return series.map(({ id, ...rest }) => ({
    ...rest,
    posts: members.filter(({ seriesId }) => seriesId === id).map(({ slug, title }) => ({ slug, title })),
  }));
}

function modifiedAt(db: Db, postId: string, publishedAt: Date): Date {
  const revision = db
    .select({ createdAt: blogPostRevision.createdAt })
    .from(blogPostRevision)
    .where(eq(blogPostRevision.postId, postId))
    .orderBy(desc(blogPostRevision.createdAt))
    .get();
  return revision && revision.createdAt > publishedAt ? revision.createdAt : publishedAt;
}

function renamedSlug(db: Db, slug: string): string | undefined {
  return db
    .select({ slug: blogPost.slug })
    .from(blogPostSlugHistory)
    .innerJoin(blogPost, eq(blogPostSlugHistory.postId, blogPost.id))
    .where(and(eq(blogPostSlugHistory.oldSlug, slug), published))
    .get()?.slug;
}

export const load: PageServerLoad = ({ locals, params, url }) => {
  const { db } = locals.deps;
  const row = db
    .select({
      authorHandle: user.profileSlug,
      authorId: user.id,
      authorImage: user.image,
      authorName: user.displayName,
      post: blogPost,
    })
    .from(blogPost)
    .leftJoin(user, eq(blogPost.authorId, user.id))
    .where(and(eq(blogPost.slug, params.slug), published))
    .get();

  if (!row) {
    const current = renamedSlug(db, params.slug);
    if (current) redirect(301, localizeHref(`/blog/${current}`));
    error(404);
  }

  const { post } = row;
  const contentHtml = post.contentBody ? renderPost(post.contentBody) : "";
  const tags = db
    .select({ id: blogTag.id, name: blogTag.name, slug: blogTag.slug })
    .from(blogPostTag)
    .innerJoin(blogTag, eq(blogPostTag.tagId, blogTag.id))
    .where(eq(blogPostTag.postId, post.id))
    .orderBy(blogTag.name)
    .all();
  const section = post.sectionId
    ? db
        .select({ name: blogSection.name, slug: blogSection.slug })
        .from(blogSection)
        .where(eq(blogSection.id, post.sectionId))
        .get()
    : undefined;
  const head = pageHead(
    post.title,
    post.seoDescription ?? post.excerpt ?? "",
    `/blog/${post.slug}`,
    [post.ogImageUrl, post.coverImageUrl].find(Boolean) ?? ogPathFor(`/blog/${post.slug}`),
  );
  const publishedAt = post.publishedAt ?? post.createdAt;
  const authorHandle = row.authorHandle ?? row.authorId;
  const structuredData = postStructuredData({
    title: post.title,
    description: head.description,
    slug: post.slug,
    image: head.image.src,
    publishedAt,
    modifiedAt: modifiedAt(db, post.id, publishedAt),
    canonicalUrl: post.canonicalUrl,
    author: row.authorName && authorHandle ? { name: row.authorName, handle: authorHandle } : null,
    section,
    tags: tags.map((tag) => tag.name),
  });

  return {
    post: {
      authorHandle,
      authorImage: row.authorImage,
      authorName: row.authorName,
      contentHtml,
      coverImageUrl: post.coverImageUrl,
      excerpt: post.excerpt,
      id: post.id,
      publishedAt,
      readingTime: estimateReadingTime(contentHtml),
      section,
      slug: post.slug,
      tags: tags.map(({ name, slug }) => ({ name, slug })),
      title: post.title,
    },
    relatedPosts: relatedTo(
      db,
      post.id,
      tags.map((tag) => tag.id),
    ),
    series: seriesOf(db, post.id),
    url: url.href,
    head: {
      ...head,
      type: "article" as const,
      twins: twinLinks(`/blog/${post.slug}`),
      published: publishedAt.toISOString(),
      structuredData,
      ...(post.canonicalUrl ? { canonical: post.canonicalUrl } : {}),
    },
  };
};
