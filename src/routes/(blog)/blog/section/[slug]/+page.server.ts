import { error } from "@sveltejs/kit";
import { asc, eq } from "drizzle-orm";

import { blog_section_meta_description } from "#lib/paraglide/messages/blog_section_meta_description.js";
import { blogPost, blogSection } from "#lib/server/db/tables/index.ts";
import { pageHead } from "#src/routes/(public)/head.ts";
import { pageNumber, postPage } from "#src/routes/(blog)/blog/queries.server.ts";

import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, params, url }) => {
  const { db } = locals.deps;
  const section = db
    .select({
      description: blogSection.description,
      id: blogSection.id,
      name: blogSection.name,
      slug: blogSection.slug,
    })
    .from(blogSection)
    .where(eq(blogSection.slug, params.slug))
    .get();
  if (!section) error(404);

  const sections = db
    .select({ name: blogSection.name, slug: blogSection.slug })
    .from(blogSection)
    .orderBy(asc(blogSection.sortOrder), asc(blogSection.name))
    .all();
  const page = pageNumber(url);
  const description = section.description ?? blog_section_meta_description({ name: section.name });
  return {
    ...(await postPage(db, eq(blogPost.sectionId, section.id), page)),
    page,
    section,
    sections,
    head: pageHead(section.name, description, "/blog"),
  };
};
