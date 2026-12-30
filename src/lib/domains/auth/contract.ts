import { z } from "zod/v4";

import { settings_password_mismatch } from "#lib/paraglide/messages/settings_password_mismatch.js";
import { validation_password_confirm } from "#lib/paraglide/messages/validation_password_confirm.js";
import { validation_password_required } from "#lib/paraglide/messages/validation_password_required.js";
import { validation_reset_token_required } from "#lib/paraglide/messages/validation_reset_token_required.js";
import { email, name, password } from "#lib/validators.ts";

export const impersonateUserSchema = z.object({
  reason: z.string().trim().min(1, "Reason is required").max(500),
});

export const stopImpersonateSchema = z.object({
  sessionToken: z.string().trim().min(1, "Session token is required").max(500),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, { error: validation_password_required }),
});

export const registerSchema = z
  .object({
    name,
    email,
    password,
    confirmPassword: z.string().min(1, { error: validation_password_confirm }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    error: settings_password_mismatch,
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  email,
});

export const resetPasswordSchema = z
  .object({
    confirmPassword: z.string().min(1, { error: validation_password_confirm }),
    password,
    token: z.string().min(1, { error: validation_reset_token_required }).max(500),
  })
  .refine((data) => data.password === data.confirmPassword, {
    error: settings_password_mismatch,
    path: ["confirmPassword"],
  });

export const MAX_SESSIONS = 5;
export const IMPERSONATION_SECONDS = 3600;
