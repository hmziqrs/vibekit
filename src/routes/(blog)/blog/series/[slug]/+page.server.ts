import { error } from "@sveltejs/kit";
import { and, asc, eq } from "drizzle-orm";

import { blog_series_meta_description } from "#lib/paraglide/messages/blog_series_meta_description.js";
import { blog_series_meta_title } from "#lib/paraglide/messages/blog_series_meta_title.js";
import { blogPost, blogPostSeries, blogSeries } from "#lib/server/db/tables/index.ts";
import { pageHead } from "#src/routes/(public)/head.ts";
import { published, withReadingTime } from "#src/routes/(blog)/blog/queries.server.ts";

import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ locals, params }) => {
  const { db } = locals.deps;
  const series = db.select().from(blogSeries).where(eq(blogSeries.slug, params.slug)).get();
  if (!series) error(404);

  const rows = db
    .select({
      contentBody: blogPost.contentBody,
      coverImageUrl: blogPost.coverImageUrl,
      createdAt: blogPost.createdAt,
      excerpt: blogPost.excerpt,
      publishedAt: blogPost.publishedAt,
      slug: blogPost.slug,
      title: blogPost.title,
    })
    .from(blogPostSeries)
    .innerJoin(blogPost, eq(blogPostSeries.postId, blogPost.id))
    .where(and(eq(blogPostSeries.seriesId, series.id), published))
    .orderBy(asc(blogPostSeries.sortOrder))
    .all();

  const description = series.description ?? blog_series_meta_description({ name: series.name });
  return {
    posts: withReadingTime(rows),
    series: { coverImageUrl: series.coverImageUrl, description: series.description, name: series.name },
    head: pageHead(blog_series_meta_title({ name: series.name }), description, "/blog"),
  };
};
