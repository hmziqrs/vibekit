export { deleteSearchIndexSchema, indexDocumentSchema, reindexSchema } from "#lib/validators/search.ts";

export const PUBLIC_SEARCH_TYPES: ReadonlySet<string> = new Set(["blog_post", "blog_series", "page"]);
export const MIN_QUERY_LENGTH = 2;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;
export const MAX_OFFSET = 10_000;
