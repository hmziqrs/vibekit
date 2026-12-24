import { z } from "zod/v4";

export { banUserSchema } from "#lib/validators/admin.ts";
export { onboardingSchema, reactivateAccountSchema } from "#lib/validators/profile.ts";

export const updateUserSchema = z.object({
  displayName: z.string().max(100).optional(),
  role: z.enum(["user", "admin"]).optional(),
  status: z.enum(["active", "suspended"]).optional(),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const REACTIVATION_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
export const ADMIN_SUSPENSION_REASON = "Account suspended by administrator.";
