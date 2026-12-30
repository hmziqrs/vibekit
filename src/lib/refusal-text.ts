import { auth_banned_body } from "#lib/paraglide/messages/auth_banned_body.js";
import { auth_login_unverified } from "#lib/paraglide/messages/auth_login_unverified.js";
import { error_429_description } from "#lib/paraglide/messages/error_429_description.js";
import { baseLocale, getLocale } from "#lib/paraglide/runtime.js";

interface Refusal {
  code?: string | undefined;
  error?: { details?: { reason?: string } };
  message?: string | undefined;
  status?: number | undefined;
}

const KNOWN: Record<string, () => string> = {
  EMAIL_NOT_VERIFIED: auth_login_unverified,
  account_banned: auth_banned_body,
};

export function refusalText({ code = "", error, message, status }: Refusal, fallback: string): string {
  if (message && getLocale() === baseLocale) return message;
  if (status === 429) return error_429_description();
  return KNOWN[error?.details?.reason ?? code]?.() ?? fallback;
}
