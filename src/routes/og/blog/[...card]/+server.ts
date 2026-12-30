import { error } from "@sveltejs/kit";

import { blogCard } from "#lib/domains/site-index/blog-cards.server.ts";
import { cachedCard } from "#lib/domains/site-index/og.server.ts";
import { getLocale } from "#lib/paraglide/runtime.js";

import type { RequestHandler } from "./$types";

export const prerender = false;

const EXTENSION = ".png";

export const GET: RequestHandler = async ({ locals, params }) => {
  if (!params.card.endsWith(EXTENSION)) error(404);
  const entry = blogCard(locals.deps.db, params.card.slice(0, -EXTENSION.length), getLocale());
  if (!entry) error(404);
  return new Response(new Uint8Array(await cachedCard(entry)), {
    headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800", "Content-Type": "image/png" },
  });
};
