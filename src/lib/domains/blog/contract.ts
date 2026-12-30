import { z } from "zod/v4";

import { validation_content_long } from "#lib/paraglide/messages/validation_content_long.js";
import { validation_excerpt_long } from "#lib/paraglide/messages/validation_excerpt_long.js";
import { validation_name_required } from "#lib/paraglide/messages/validation_name_required.js";
import { validation_tag_name_required } from "#lib/paraglide/messages/validation_tag_name_required.js";
import { validation_title_long } from "#lib/paraglide/messages/validation_title_long.js";
import { validation_title_required } from "#lib/paraglide/messages/validation_title_required.js";
import { validation_url_invalid } from "#lib/paraglide/messages/validation_url_invalid.js";
import { slug } from "#lib/validators.ts";

const urlOrPath = z
  .string()
  .refine(
    (v) => {
      if (v.startsWith("/")) return true;
      return URL.canParse(v);
    },
    { error: validation_url_invalid },
  )
  .optional()
  .nullable();

export const postFieldsSchema = z.object({
  canonicalUrl: z.string().url({ error: validation_url_invalid }).optional().nullable(),
  contentBody: z.string().max(100_000, { error: validation_content_long }).optional().nullable(),
  coverImageUrl: urlOrPath,
  excerpt: z.string().max(500, { error: validation_excerpt_long }).trim().optional().nullable(),
  ogImageUrl: urlOrPath,
  sectionId: z.string().min(1).max(200).optional().nullable(),
  seoDescription: z.string().max(500).trim().optional().nullable(),
  seoTitle: z.string().max(200).trim().optional().nullable(),
  seriesIds: z.array(z.object({ id: z.string().min(1).max(200), sortOrder: z.number().int().min(0) })).optional(),
  slug,
  status: z.enum(["draft", "published", "archived", "scheduled"]).default("draft"),
  tagIds: z.array(z.string().min(1).max(200)).optional(),
  title: z.string().trim().min(1, { error: validation_title_required }).max(200, { error: validation_title_long }),
});

export const updatePostSchema = z.object({
  baseUpdatedAt: z.string().datetime().optional(),
  canonicalUrl: z.string().url().optional().nullable(),
  contentBody: z.string().max(100_000).optional().nullable(),
  coverImageUrl: urlOrPath,
  excerpt: z.string().max(500).trim().optional().nullable(),
  ogImageUrl: urlOrPath,
  scheduledAt: z
    .string()
    .datetime()
    .optional()
    .nullable()
    .transform((v) => {
      if (v) return new Date(v);
      if (v === null) return null;
      return undefined;
    }),
  sectionId: z.string().min(1).max(200).optional().nullable(),
  seoDescription: z.string().max(500).trim().optional().nullable(),
  seoTitle: z.string().max(200).trim().optional().nullable(),
  seriesIds: z.array(z.object({ id: z.string().min(1).max(200), sortOrder: z.number().int().min(0) })).optional(),
  slug: slug.optional(),
  status: z.enum(["draft", "published", "archived", "scheduled"]).optional(),
  tagIds: z.array(z.string().min(1).max(200)).optional(),
  title: z.string().trim().min(1).max(200).optional(),
});

export const createSeriesSchema = z.object({
  coverImageUrl: z.string().url().optional().nullable(),
  description: z.string().max(1000).trim().optional().nullable(),
  name: z.string().trim().min(1, { error: validation_name_required }).max(200),
  slug,
});

export const updateSeriesSchema = z.object({
  coverImageUrl: z.string().url().optional().nullable(),
  description: z.string().max(1000).trim().optional().nullable(),
  name: z.string().trim().min(1).max(200).optional(),
  slug: slug.optional(),
});

export const createSectionSchema = z.object({
  description: z.string().max(1000).trim().optional().nullable(),
  name: z.string().trim().min(1, { error: validation_name_required }).max(200),
  slug,
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

export const updateSectionSchema = z.object({
  description: z.string().max(1000).trim().optional().nullable(),
  name: z.string().trim().min(1, { error: validation_name_required }).max(200).optional(),
  slug: slug.optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

export const createTagSchema = z.object({
  name: z.string().trim().min(1, { error: validation_tag_name_required }).max(100),
});

export const updateTagSchema = z.object({
  name: z.string().trim().min(1, { error: validation_tag_name_required }).max(100),
});

export const bulkActionSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, "At least one ID is required").max(100),
});

export const linkPreviewSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "URL is required")
    .url("Invalid URL format")
    .refine((val) => val.startsWith("https://") || val.startsWith("http://"), "URL must use http or https protocol")
    .refine((val) => {
      try {
        const parsed = new URL(val);
        const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
        const blockedHosts = [
          "localhost",
          "127.0.0.1",
          "0.0.0.0",
          "::1",
          "169.254.169.254",
          "metadata.google.internal",
        ];
        if (blockedHosts.includes(hostname)) return false;
        if (hostname.match(/^10\./) || hostname.match(/^172\.(1[6-9]|2\d|3[0-1])\./) || hostname.match(/^192\.168\./)) {
          return false;
        }
        return true;
      } catch {
        return false;
      }
    }, "URL must not point to internal or private addresses"),
});

export const createPostSchema = postFieldsSchema
  .extend({ scheduledAt: z.string().datetime().optional().nullable() })
  .refine((post) => post.status !== "scheduled" || Boolean(post.scheduledAt), {
    message: "A scheduled post needs a date",
    path: ["scheduledAt"],
  });

export type CreatePost = z.infer<typeof createPostSchema>;

export interface PostVersions {
  previousUpdatedAt: string;
  updatedAt: string;
}
