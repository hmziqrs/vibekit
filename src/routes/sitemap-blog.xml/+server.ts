import { blogSitemap } from "#lib/domains/site-index/service.server.ts";
import site from "#lib/site.ts";

import type { RequestHandler } from "./$types";

export const prerender = false;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function entry(path: string, changefreq: string, priority: string, updated?: Date): string {
  const lastmod = updated ? `\n    <lastmod>${updated.toISOString()}</lastmod>` : "";
  return `  <url>
    <loc>${escapeXml(`${site.url}${path}`)}</loc>${lastmod}
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
}

export const GET: RequestHandler = ({ locals }) => {
  const { posts, tags } = blogSitemap(locals.deps.db);
  const urls = [
    ...posts.map((post) => entry(`/blog/${post.slug}`, "monthly", "0.7", post.updatedAt)),
    ...tags.map((tag) => entry(`/blog?tag=${encodeURIComponent(tag.slug)}`, "weekly", "0.5")),
  ].join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
