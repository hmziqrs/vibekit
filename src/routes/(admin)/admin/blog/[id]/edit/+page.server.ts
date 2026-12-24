import { error } from "@sveltejs/kit";
import { eq } from "drizzle-orm";

import {
  blogPost,
  blogPostSeries,
  blogPostTag,
  blogSection,
  blogSeries,
  blogTag,
} from "#lib/server/db/tables/index.ts";

import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, locals }) => {
  const { db } = locals.deps;
  const post = db.select().from(blogPost).where(eq(blogPost.id, params.id)).get();

  if (!post) error(404, "Post not found");

  const postTags = db
    .select({ id: blogTag.id, name: blogTag.name })
    .from(blogPostTag)
    .innerJoin(blogTag, eq(blogPostTag.tagId, blogTag.id))
    .where(eq(blogPostTag.postId, post.id))
    .all();
  const postSeries = db
    .select({ id: blogSeries.id, name: blogSeries.name, sortOrder: blogPostSeries.sortOrder })
    .from(blogPostSeries)
    .innerJoin(blogSeries, eq(blogPostSeries.seriesId, blogSeries.id))
    .where(eq(blogPostSeries.postId, post.id))
    .all();

  const section = post.sectionId
    ? db
        .select({ id: blogSection.id, name: blogSection.name })
        .from(blogSection)
        .where(eq(blogSection.id, post.sectionId))
        .get()
    : undefined;

  return { post, postSection: section ?? null, postSeries, postTags };
};
