import { llmsText } from "@hmziqrs/brand-core/llms";

import { PUBLIC_PAGES } from "#lib/domains/site-index/pages.ts";
import { home_meta_description } from "#lib/paraglide/messages/home_meta_description.js";
import { baseLocale } from "#lib/paraglide/runtime.js";
import site from "#lib/site.ts";

import type { RequestHandler } from "./$types";

export const prerender = true;

export const GET: RequestHandler = () => {
  const options = { locale: baseLocale };
  const links = PUBLIC_PAGES.map((page) => {
    const [title, description] = page.meta(options);
    return { title, description, path: page.path };
  });
  const body = llmsText({
    name: site.name,
    description: home_meta_description({}, options),
    url: site.url,
    trailingSlash: site.trailingSlash,
    sections: [{ title: "Pages", links }],
  });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
