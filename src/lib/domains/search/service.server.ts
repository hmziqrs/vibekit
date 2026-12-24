import {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  MAX_OFFSET,
  MIN_QUERY_LENGTH,
  PUBLIC_SEARCH_TYPES,
} from "#lib/domains/search/contract.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { BadRequestError } from "#lib/server/errors.ts";
import {
  reindexAllBlogPosts,
  reindexAllComments,
  reindexAllItems,
  reindexAllUsers,
} from "#lib/server/search/indexer.ts";
import type { SearchAdapter } from "#lib/server/search/types.ts";

function clamp(value: string | null, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!value || !Number.isInteger(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function publicTypes(requested: string | null): string[] {
  const types = requested?.split(",").filter(Boolean) ?? [];
  if (types.length === 0) return [...PUBLIC_SEARCH_TYPES];
  return types.filter((type) => PUBLIC_SEARCH_TYPES.has(type));
}

function publicHref(entityType: string, { slug, url }: Record<string, unknown> = {}): string | undefined {
  if (entityType === "page") return typeof url === "string" && /^\/(?![/\\])/.test(url) ? url : undefined;
  if (typeof slug !== "string" || !slug) return undefined;
  const base = entityType === "blog_series" ? "/blog/series" : "/blog";
  return `${base}/${encodeURIComponent(slug)}`;
}

export async function publicSearch(search: SearchAdapter, params: URLSearchParams) {
  const query = params.get("q")?.trim() ?? "";
  const entityTypes = publicTypes(params.get("types"));
  if (query.length < MIN_QUERY_LENGTH || entityTypes.length === 0) return { hits: [], query, total: 0 };
  const { hits, total } = await search.search(query, {
    entityTypes,
    limit: clamp(params.get("limit"), DEFAULT_LIMIT, 1, MAX_LIMIT),
    offset: clamp(params.get("offset"), 0, 0, MAX_OFFSET),
  });
  const visible = hits.map(({ entityId, entityType, highlights, metadata, score, title }) => ({
    entityId,
    entityType,
    highlights,
    href: publicHref(entityType, metadata),
    score,
    title,
  }));
  return { hits: visible, query, total };
}

const REINDEXERS = {
  blog_post: reindexAllBlogPosts,
  comment: reindexAllComments,
  item: reindexAllItems,
  user: reindexAllUsers,
};

export async function reindex(db: Db, entityType: string | undefined): Promise<Record<string, number>> {
  if (entityType) {
    if (!Object.hasOwn(REINDEXERS, entityType)) throw new BadRequestError(`Unknown entity type: ${entityType}`);
    return { [entityType]: await REINDEXERS[entityType as keyof typeof REINDEXERS](db) };
  }
  const [blogPosts, items, users, comments] = await Promise.all([
    reindexAllBlogPosts(db),
    reindexAllItems(db),
    reindexAllUsers(db),
    reindexAllComments(db),
  ]);
  return { blogPosts, comments, items, users };
}
