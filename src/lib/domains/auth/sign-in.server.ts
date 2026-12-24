import type { RequestEvent } from "@sveltejs/kit";

import { sendAlert } from "#lib/domains/auth/alerts.server.ts";
import { findRecipientByEmail, findRecipientById, isSuspended } from "#lib/domains/auth/service.server.ts";
import { checkLockout, reserveAttempt, resetAttempts } from "#lib/server/auth-lockout.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { createEmailService } from "#lib/server/email/index.ts";
import { writeSecurityEvent, type SecurityEventType } from "#lib/server/services/security-events.ts";

const SIGN_IN_PATH = "/api/auth/sign-in/email";
const MINUTE_MS = 60_000;

const TRACKED_PATHS: Record<string, SecurityEventType> = {
  "/api/auth/change-password": "password_change",
  "/api/auth/sign-in/social": "login",
  "/api/auth/two-factor/disable": "two_factor_disabled",
  "/api/auth/two-factor/enable": "two_factor_enabled",
  "/api/auth/sign-out": "logout",
};

interface Attempt {
  db: Db;
  email: string;
  ipAddress: string;
  userAgent: string | undefined;
}

function alerts(event: RequestEvent) {
  const { email, env } = event.locals.deps;
  return createEmailService(email, env.origin);
}

interface Refusal {
  status: number;
  code: string;
  message: string;
  reason: string;
  headers?: Record<string, string>;
}

function refusal({ status, code, message, reason, headers = {} }: Refusal): Response {
  const error = { code, message, status, details: { reason } };
  return Response.json({ error, message }, { status, headers });
}

async function refuseLocked(event: RequestEvent, attempt: Attempt, lockedUntil: Date): Promise<Response> {
  const { db, email, ipAddress, userAgent } = attempt;
  await writeSecurityEvent(db, { eventType: "account_locked", ipAddress, metadata: { email }, userAgent });
  sendAlert(alerts(event), findRecipientByEmail(db, email), { eventType: "account_locked", ipAddress, userAgent });
  const waitMs = lockedUntil.getTime() - Date.now();
  const minutes = Math.max(1, Math.ceil(waitMs / MINUTE_MS));
  return refusal({
    status: 429,
    code: "rate_limited",
    message: `Too many failed attempts. Try again in ${minutes} minute(s).`,
    reason: "account_locked",
    headers: { "Retry-After": String(Math.max(1, Math.ceil(waitMs / 1000))) },
  });
}

async function refuseSignIn(event: RequestEvent, attempt: Attempt): Promise<Response | null> {
  const { lockedUntil } = await checkLockout(attempt.db, attempt.email);
  if (lockedUntil) return refuseLocked(event, attempt, lockedUntil);
  if (!isSuspended(attempt.db, attempt.email)) return null;
  const message = "This account has been suspended.";
  return refusal({ status: 403, code: "forbidden", message, reason: "account_banned" });
}

interface Counted {
  attemptCount: number;
  lockedOut: boolean;
}

async function recordFailure(event: RequestEvent, attempt: Attempt, counted: Counted): Promise<void> {
  const { db, email, ipAddress, userAgent } = attempt;
  const { attemptCount, lockedOut } = counted;
  const metadata = { attemptCount, email };
  await writeSecurityEvent(db, { eventType: "login_failed", ipAddress, metadata, userAgent });
  if (!lockedOut) return;
  await writeSecurityEvent(db, {
    eventType: "account_locked",
    ipAddress,
    metadata: { ...metadata, reason: "brute_force" },
    userAgent,
  });
  sendAlert(alerts(event), findRecipientByEmail(db, email), {
    details: `${attemptCount} failed attempts from ${ipAddress}`,
    eventType: "account_locked",
    ipAddress,
    userAgent,
  });
}

async function submittedEmail(request: Request): Promise<string> {
  const type = request.headers.get("content-type")?.toLowerCase() ?? "";
  const copy = request.clone();
  const isForm = !type.startsWith("application/json") && type.includes("application/x-www-form-urlencoded");
  const email = isForm
    ? await copy.formData().then(
        (form) => form.getAll("email").at(-1),
        () => null,
      )
    : ((await copy.json().catch(() => null)) as { email?: unknown } | null)?.email;
  return typeof email === "string" ? email.toLowerCase().trim() : "";
}

async function signIn(event: RequestEvent, context: Omit<Attempt, "email">): Promise<Response> {
  const { auth } = event.locals;
  const email = await submittedEmail(event.request);
  if (!email) return auth.handler(event.request);
  const attempt = { ...context, email };
  const refused = await refuseSignIn(event, attempt);
  if (refused) return refused;
  const reserved = reserveAttempt(attempt.db, email);
  if (reserved.lockedUntil) return refuseLocked(event, attempt, reserved.lockedUntil);
  const response = await auth.handler(event.request);
  await (response.status < 400 ? resetAttempts(attempt.db, email) : recordFailure(event, attempt, reserved));
  return response;
}

async function trackEvent(event: RequestEvent, context: Omit<Attempt, "email">, eventType: SecurityEventType) {
  const { db, ipAddress, userAgent } = context;
  const userId = event.locals.user?.id;
  await writeSecurityEvent(db, { eventType, ipAddress, userAgent, userId });
  const changesTwoFactor = eventType === "two_factor_enabled" || eventType === "two_factor_disabled";
  if (!userId || (eventType !== "password_change" && !changesTwoFactor)) return;
  sendAlert(alerts(event), findRecipientById(db, userId), {
    eventType: changesTwoFactor ? "two_factor_change" : "password_change",
    ipAddress,
    userAgent,
  });
}

export async function handleAuthRequest(event: RequestEvent): Promise<Response> {
  const { auth, deps, clientAddress } = event.locals;
  const { pathname } = event.url;
  if (event.request.method !== "POST") return auth.handler(event.request);
  const context = {
    db: deps.db,
    ipAddress: clientAddress,
    userAgent: event.request.headers.get("user-agent") ?? undefined,
  };
  if (pathname === SIGN_IN_PATH) return signIn(event, context);
  const userId = event.locals.user?.id;
  const response = await auth.handler(event.request);
  const eventType = TRACKED_PATHS[pathname];
  if (eventType && response.status < 400 && (eventType !== "logout" || userId)) {
    await trackEvent(event, context, eventType);
  }
  return response;
}
