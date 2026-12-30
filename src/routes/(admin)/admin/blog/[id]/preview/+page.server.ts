import { error } from "@sveltejs/kit";
import { eq } from "drizzle-orm";

import { renderPost } from "#lib/markdown.ts";
import { blogPost } from "#lib/server/db/tables/index.ts";

import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, locals }) => {
  const post = locals.deps.db
    .select({
      contentBody: blogPost.contentBody,
      coverImageUrl: blogPost.coverImageUrl,
      createdAt: blogPost.createdAt,
      id: blogPost.id,
      publishedAt: blogPost.publishedAt,
      status: blogPost.status,
      title: blogPost.title,
    })
    .from(blogPost)
    .where(eq(blogPost.id, params.id))
    .get();

  if (!post) error(404, "Post not found");

  const { contentBody, ...details } = post;
  return { post: { ...details, contentHtml: contentBody ? renderPost(contentBody) : "" } };
};
