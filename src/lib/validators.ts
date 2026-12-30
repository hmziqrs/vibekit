import { z } from "zod/v4";

import { validation_display_name_long } from "#lib/paraglide/messages/validation_display_name_long.js";
import { validation_display_name_required } from "#lib/paraglide/messages/validation_display_name_required.js";
import { validation_email_invalid } from "#lib/paraglide/messages/validation_email_invalid.js";
import { validation_email_long } from "#lib/paraglide/messages/validation_email_long.js";
import { validation_name_long } from "#lib/paraglide/messages/validation_name_long.js";
import { validation_name_required } from "#lib/paraglide/messages/validation_name_required.js";
import { validation_password_long } from "#lib/paraglide/messages/validation_password_long.js";
import { validation_password_lowercase } from "#lib/paraglide/messages/validation_password_lowercase.js";
import { validation_password_number } from "#lib/paraglide/messages/validation_password_number.js";
import { validation_password_short } from "#lib/paraglide/messages/validation_password_short.js";
import { validation_password_uppercase } from "#lib/paraglide/messages/validation_password_uppercase.js";
import { validation_slug_format } from "#lib/paraglide/messages/validation_slug_format.js";
import { validation_slug_long } from "#lib/paraglide/messages/validation_slug_long.js";
import { validation_slug_required } from "#lib/paraglide/messages/validation_slug_required.js";

export const email = z.email({ error: validation_email_invalid }).max(254, { error: validation_email_long });

export const password = z
  .string()
  .min(8, { error: validation_password_short })
  .max(128, { error: validation_password_long })
  .refine((val) => /[A-Z]/.test(val), { error: validation_password_uppercase })
  .refine((val) => /[a-z]/.test(val), { error: validation_password_lowercase })
  .refine((val) => /[0-9]/.test(val), { error: validation_password_number });

export const name = z
  .string()
  .trim()
  .min(1, { error: validation_name_required })
  .max(100, { error: validation_name_long });

export const slug = z
  .string()
  .min(1, { error: validation_slug_required })
  .max(200, { error: validation_slug_long })
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: validation_slug_format });

export const displayName = z
  .string()
  .trim()
  .min(1, { error: validation_display_name_required })
  .max(100, { error: validation_display_name_long })
  .optional()
  .nullable();
