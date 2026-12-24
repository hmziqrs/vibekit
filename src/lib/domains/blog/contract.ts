import { z } from "zod/v4";

import { createPostSchema as basePostSchema } from "#lib/validators/blog.ts";

export {
  bulkActionSchema,
  createSectionSchema,
  createSeriesSchema,
  createTagSchema,
  linkPreviewSchema,
  updatePostSchema,
  updateSectionSchema,
  updateSeriesSchema,
  updateTagSchema,
} from "#lib/validators/blog.ts";

export const createPostSchema = basePostSchema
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
