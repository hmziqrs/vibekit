import { z } from "zod/v4";

import { validation_bio_long } from "#lib/paraglide/messages/validation_bio_long.js";
import { validation_password_required } from "#lib/paraglide/messages/validation_password_required.js";
import { validation_timezone_invalid } from "#lib/paraglide/messages/validation_timezone_invalid.js";

import { displayName, email, name } from "./common";

export { displayName };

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

export const notificationPreferenceSchema = z.object({
  channel: z.enum(["email", "in_app", "push"]),
  enabled: z.boolean(),
  type: z.enum(["broadcast", "comment", "general", "mention"]),
});
