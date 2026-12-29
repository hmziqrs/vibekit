import { localizedPath, robotsText } from "@hmziqrs/brand-core/i18n/routing";

import { baseLocale, locales } from "#lib/paraglide/runtime.js";
import site from "#lib/site.ts";

import type { RequestHandler } from "./$types";

export const prerender = true;

const PRIVATE_ROOTS = ["/app", "/admin", "/api"];

const disallow = PRIVATE_ROOTS.flatMap((root) =>
  locales.flatMap((locale) => {
    const path = localizedPath(root, locale, { locales, baseLocale });
    return [`${path}$`, `${path}/`];
  }),
);

export const GET: RequestHandler = () =>
  new Response(robotsText({ ai: "allow", disallow, sitemapUrl: `${site.url}/sitemap-index.xml` }), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
