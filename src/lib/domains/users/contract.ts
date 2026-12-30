import { z } from "zod/v4";

import { validation_bio_long } from "#lib/paraglide/messages/validation_bio_long.js";
import { validation_password_required } from "#lib/paraglide/messages/validation_password_required.js";
import { validation_timezone_invalid } from "#lib/paraglide/messages/validation_timezone_invalid.js";
import { displayName, email, name } from "#lib/validators.ts";

export const banUserSchema = z.object({
  durationDays: z.number().int().min(1).max(3650).optional(),
  reason: z.string().trim().min(1, "Ban reason is required").max(1000),
});

export const bio = z.string().max(500, { error: validation_bio_long }).optional().nullable();

export const timezone = z.string().max(50, { error: validation_timezone_invalid }).optional().nullable();

export const updateProfileSchema = z.object({
  bio,
  displayName,
  name,
  timezone,
});

export const onboardingSchema = z.object({
  completed: z.boolean().optional(),
  step: z
    .number()
    .int()
    .transform((v) => Math.min(Math.max(0, v), 3))
    .optional(),
});

export const reactivateAccountSchema = z.object({
  email,
  password: z.string().min(1, { error: validation_password_required }),
});

export const updateUserSchema = z.object({
  displayName: z.string().max(100).optional(),
  role: z.enum(["user", "admin"]).optional(),
  status: z.enum(["active", "suspended"]).optional(),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const REACTIVATION_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
export const ADMIN_SUSPENSION_REASON = "Account suspended by administrator.";
