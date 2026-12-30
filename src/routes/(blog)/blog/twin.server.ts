import { error } from "@sveltejs/kit";

import { twinResponse, type TwinFormat } from "#lib/domains/site-index/twin.server.ts";
import { baseLocale } from "#lib/paraglide/runtime.js";
import { documentMarkdown, MARKDOWN, MASKED_TEXT, paragraphText } from "#lib/post-markdown.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { publishedPost } from "#src/routes/(blog)/blog/queries.server.ts";

const HEADERS = { "Cache-Control": "public, max-age=300, stale-while-revalidate=60" };

export function postTwin(db: Db, slug: string, format: TwinFormat): Response {
  const post = publishedPost(db, slug);
  if (!post) error(404);
  const literal = format === "md" ? MARKDOWN : MASKED_TEXT;
  const body = post.contentBody ?? "";
  const entry = {
    slug: post.slug,
    kind: "blog",
    path: `/blog/${post.slug}`,
    locales: [baseLocale],
    title: literal.prose(post.title),
    description: paragraphText(post.excerpt ?? "", literal),
    body: documentMarkdown(body, literal) ?? body,
  };
  return twinResponse(format, entry, { headers: HEADERS });
}
