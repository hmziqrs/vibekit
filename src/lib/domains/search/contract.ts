import { z } from "zod/v4";

export const indexDocumentSchema = z.object({
  content: z.string().trim().min(1).max(50_000),
  entityId: z.string().trim().min(1).max(200),
  entityType: z.string().trim().min(1).max(50),
  metadata: z.record(z.string(), z.unknown()).optional(),
  title: z.string().trim().min(1).max(500),
});

export const reindexSchema = z.object({
  entityType: z.enum(["blog_post", "comment", "item", "user"]).optional(),
});

export const deleteSearchIndexSchema = z.object({
  entityId: z.string().trim().min(1, "Entity ID is required"),
  entityType: z.string().trim().min(1, "Entity type is required"),
});

export const PUBLIC_SEARCH_TYPES: ReadonlySet<string> = new Set(["blog_post", "blog_series", "page"]);
export const MIN_QUERY_LENGTH = 2;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;
export const MAX_OFFSET = 10_000;
