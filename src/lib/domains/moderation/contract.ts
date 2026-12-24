import { z } from "zod/v4";

export { appealSchema } from "#lib/validators/contact.ts";
export { createReportSchema, type CreateReportInput } from "#lib/validators/report.ts";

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
