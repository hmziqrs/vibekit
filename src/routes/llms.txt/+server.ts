import { llmsText } from "@hmziqrs/brand-core/llms";

import { PUBLIC_PAGES } from "#lib/domains/site-index/pages.ts";
import { publishedPostLinks } from "#lib/domains/site-index/service.server.ts";
import { blog_title } from "#lib/paraglide/messages/blog_title.js";
import { home_meta_description } from "#lib/paraglide/messages/home_meta_description.js";
import { baseLocale } from "#lib/paraglide/runtime.js";
import site from "#lib/site.ts";

import type { RequestHandler } from "./$types";

export const prerender = false;

const oneLine = (value: string): string => value.replaceAll(/\s+/g, " ").trim();

export const GET: RequestHandler = ({ locals }) => {
  const options = { locale: baseLocale };
  const links = PUBLIC_PAGES.map((page) => {
    const [title, description] = page.meta(options);
    return { title, description, path: page.path };
  });
  const posts = publishedPostLinks(locals.deps.db).map(({ excerpt, slug, title }) => ({
    title: oneLine(title),
    description: excerpt ? oneLine(excerpt) : undefined,
    path: `/blog/${slug}`,
  }));
  const body = llmsText({
    name: site.name,
    description: home_meta_description({}, options),
    url: site.url,
    trailingSlash: site.trailingSlash,
    sections: [
      { title: "Pages", links },
      { title: blog_title({}, options), links: posts },
    ],
  });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
