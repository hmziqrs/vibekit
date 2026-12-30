import { sitemapIndex } from "@hmziqrs/brand-core/i18n/routing";

import site from "#lib/site.ts";

import type { RequestHandler } from "./$types";

export const prerender = true;

export const GET: RequestHandler = () =>
  new Response(sitemapIndex(site, ["/sitemap-0.xml", "/sitemap-blog.xml"]), {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
