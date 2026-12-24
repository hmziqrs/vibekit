import { loadBlogIndex } from "#lib/domains/blog/service.server.ts";
import { blog_description } from "#lib/paraglide/messages/blog_description.js";
import { blog_title } from "#lib/paraglide/messages/blog_title.js";
import { blog_title_page } from "#lib/paraglide/messages/blog_title_page.js";
import { blog_title_search } from "#lib/paraglide/messages/blog_title_search.js";
import { pageHead } from "#src/routes/(public)/head.ts";

import { pageNumber, withReadingTime } from "./queries.server.ts";
import type { PageServerLoad } from "./$types";

function param(url: URL, name: string): string | null {
  const value = url.searchParams.get(name)?.trim() ?? "";
  return value === "" ? null : value;
}

export const load: PageServerLoad = async ({ locals, url }) => {
  const data = await loadBlogIndex(locals.deps, {
    q: param(url, "q"),
    tag: param(url, "tag"),
    page: pageNumber(url),
  });
  let title = blog_title();
  if (data.page > 1) title = blog_title_page({ page: data.page });
  else if (data.q) title = blog_title_search({ query: data.q });
  return { ...data, posts: withReadingTime(data.posts), head: pageHead(title, blog_description(), "/blog") };
};
