import { z } from "zod/v4";

import { validation_name_required } from "#lib/paraglide/messages/validation_name_required.js";

export const appealSchema = z.object({
  email: z.string().trim().min(1, "Email is required").max(200),
  message: z.string().trim().min(1, "Message is required").max(5000),
  name: z.string().trim().min(1, { error: validation_name_required }).max(100),
});

export const createReportSchema = z.object({
  description: z.string().max(1000, "Description must be at most 1000 characters").trim().optional(),
  entityId: z.string().trim().min(1, "Entity ID is required").max(200),
  entityType: z.enum(["blogPost", "comment", "contactSubmission", "item", "organization", "team", "user"]),
  reason: z.enum(["harassment", "inappropriate", "misinformation", "other", "spam"]),
});

export type CreateReportInput = z.infer<typeof createReportSchema>;

export const REPORT_STATUSES = ["pending", "reviewing", "resolved", "dismissed"] as const;

export const REPORT_ENTITY_TYPES = [
  "blogPost",
  "comment",
  "contactSubmission",
  "item",
  "organization",
  "team",
  "user",
] as const;

const resolutionNote = z.string().trim().max(500, "Note must be at most 500 characters");

export const updateReportSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("reviewing"), resolutionNote: resolutionNote.optional() }),
  z.object({
    status: z.enum(["resolved", "dismissed"]),
    resolutionNote: resolutionNote.min(1, "Resolution note is required"),
  }),
]);

export type UpdateReportInput = z.infer<typeof updateReportSchema>;
