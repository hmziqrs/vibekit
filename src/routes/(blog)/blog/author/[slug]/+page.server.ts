import { error } from "@sveltejs/kit";
import { and, eq, or } from "drizzle-orm";

import { blog_author_meta_description } from "#lib/paraglide/messages/blog_author_meta_description.js";
import { blog_author_meta_title } from "#lib/paraglide/messages/blog_author_meta_title.js";
import { blogPost, user } from "#lib/server/db/tables/index.ts";
import { pageHead } from "#src/routes/(public)/head.ts";
import { pageNumber, postPage } from "#src/routes/(blog)/blog/queries.server.ts";

import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, params, url }) => {
  const { db } = locals.deps;
  const { slug } = params;
  const author = db
    .select({
      bio: user.bio,
      displayName: user.displayName,
      id: user.id,
      image: user.image,
      profileSlug: user.profileSlug,
      userName: user.name,
    })
    .from(user)
    .where(and(eq(user.status, "active"), or(eq(user.profileSlug, slug), eq(user.id, slug))))
    .get();
  if (!author) error(404);

  const page = pageNumber(url);
  const list = await postPage(db, eq(blogPost.authorId, author.id), page);
  if (slug === author.id && !author.profileSlug && list.total === 0) error(404);

  const name = author.displayName ?? author.userName;
  const handle = author.profileSlug ?? author.id;
  const title = blog_author_meta_title({ name });
  return {
    ...list,
    page,
    author: { bio: author.bio, image: author.image, name, handle },
    head: pageHead(title, blog_author_meta_description({ name }), `/blog/author/${handle}`),
  };
};
