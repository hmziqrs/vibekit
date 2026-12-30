import { localizedSitemap } from "@hmziqrs/brand-core/i18n/routing";

import { PUBLIC_PAGES } from "#lib/domains/site-index/pages.ts";
import { locales } from "#lib/paraglide/runtime.js";
import site from "#lib/site.ts";

import type { RequestHandler } from "./$types";

export const prerender = true;

export const GET: RequestHandler = () =>
  new Response(localizedSitemap(PUBLIC_PAGES, locales, site), {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
