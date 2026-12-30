import { z } from "zod/v4";

import { validation_message_long } from "#lib/paraglide/messages/validation_message_long.js";
import { validation_message_short } from "#lib/paraglide/messages/validation_message_short.js";
import { validation_name_required } from "#lib/paraglide/messages/validation_name_required.js";
import { validation_subject_long } from "#lib/paraglide/messages/validation_subject_long.js";
import { validation_subject_required } from "#lib/paraglide/messages/validation_subject_required.js";

import { email, name } from "./common";

export const contactSchema = z.object({
  email,
  message: z.string().trim().min(10, { error: validation_message_short }).max(5000, { error: validation_message_long }),
  name,
  subject: z
    .string()
    .trim()
    .min(1, { error: validation_subject_required })
    .max(200, { error: validation_subject_long }),
});

export const appealSchema = z.object({
  email: z.string().trim().min(1, "Email is required").max(200),
  message: z.string().trim().min(1, "Message is required").max(5000),
  name: z.string().trim().min(1, { error: validation_name_required }).max(100),
});
