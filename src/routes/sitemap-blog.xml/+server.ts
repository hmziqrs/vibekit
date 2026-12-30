import { localizedSitemap } from "@hmziqrs/brand-core/i18n/routing";

import { blogSitemap } from "#lib/domains/site-index/service.server.ts";
import { baseLocale, locales } from "#lib/paraglide/runtime.js";
import site from "#lib/site.ts";

import type { RequestHandler } from "./$types";

export const prerender = false;

export const GET: RequestHandler = ({ locals }) => {
  const { posts, tags, sections, series, authors } = blogSitemap(locals.deps.db);
  const listings = [
    ...tags.map(({ slug }) => ["tag", slug]),
    ...sections.map(({ slug }) => ["section", slug]),
    ...series.map(({ slug }) => ["series", slug]),
    ...authors.map(({ handle }) => ["author", handle]),
  ];
  const entries = [
    ...posts.map((post) => ({
      path: `/blog/${post.slug}`,
      locales: [baseLocale],
      lastmod: post.updatedAt.toISOString(),
      changefreq: "monthly",
      priority: 0.7,
    })),
    ...listings.map(([kind, slug = ""]) => ({
      path: `/blog/${kind}/${encodeURIComponent(slug)}`,
      changefreq: "weekly",
      priority: 0.5,
    })),
  ];
  return new Response(localizedSitemap(entries, locales, site), {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
