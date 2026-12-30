import { error } from "@sveltejs/kit";
import { eq } from "drizzle-orm";

import { loadBlogIndex } from "#lib/domains/blog/service.server.ts";
import { blog_tag_meta_description } from "#lib/paraglide/messages/blog_tag_meta_description.js";
import { blog_tag_meta_title } from "#lib/paraglide/messages/blog_tag_meta_title.js";
import { blogTag } from "#lib/server/db/tables/index.ts";
import { pageHead } from "#src/routes/(public)/head.ts";

import { pageNumber, withReadingTime } from "#src/routes/(blog)/blog/queries.server.ts";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, params, url }) => {
  const tag = locals.deps.db
    .select({ name: blogTag.name, slug: blogTag.slug })
    .from(blogTag)
    .where(eq(blogTag.slug, params.slug))
    .get();
  if (!tag) error(404);

  const data = await loadBlogIndex(locals.deps, { q: null, tag: tag.slug, page: pageNumber(url) });
  const title = blog_tag_meta_title({ name: tag.name });
  return {
    page: data.page,
    posts: withReadingTime(data.posts),
    tag,
    tags: data.tags,
    total: data.total,
    head: pageHead(title, blog_tag_meta_description({ name: tag.name }), `/blog/tag/${tag.slug}`),
  };
};
