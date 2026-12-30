import { localizedSitemap } from "@hmziqrs/brand-core/i18n/routing";

import { blogSitemap } from "#lib/domains/site-index/service.server.ts";
import { baseLocale, locales } from "#lib/paraglide/runtime.js";
import site from "#lib/site.ts";

import type { RequestHandler } from "./$types";

export const prerender = false;

export const GET: RequestHandler = ({ locals }) => {
  const { posts, tags } = blogSitemap(locals.deps.db);
  const entries = [
    ...posts.map((post) => ({
      path: `/blog/${post.slug}`,
      locales: [baseLocale],
      lastmod: post.updatedAt.toISOString(),
      changefreq: "monthly",
      priority: 0.7,
    })),
    ...tags.map((tag) => ({
      path: `/blog/tag/${encodeURIComponent(tag.slug)}`,
      changefreq: "weekly",
      priority: 0.5,
    })),
  ];
  return new Response(localizedSitemap(entries, locales, site), {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
