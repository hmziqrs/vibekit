import { error } from "@sveltejs/kit";
import { eq } from "drizzle-orm";

import { blogPost } from "#lib/server/db/tables/index.ts";

import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, locals }) => {
  const post = locals.deps.db.select().from(blogPost).where(eq(blogPost.id, params.id)).get();

  if (!post) error(404, "Post not found");

  return { post };
};
