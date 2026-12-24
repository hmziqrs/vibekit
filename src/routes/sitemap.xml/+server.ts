import type { RequestHandler } from "./$types";

export const prerender = false;

export const GET: RequestHandler = () =>
  new Response(null, { status: 308, headers: { Location: "/sitemap-index.xml" } });
