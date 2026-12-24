import { getRequestEvent } from "$app/server";
import { passkey } from "@better-auth/passkey";
import type { BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth/minimal";
import { twoFactor } from "better-auth/plugins";
import { sveltekitCookies } from "better-auth/svelte-kit";
import { uuidv7 } from "uuidv7";

import type { AlertSender } from "#lib/domains/auth/alerts.server.ts";
import { breachPlugin } from "#lib/domains/auth/breach-plugin.server.ts";
import { ledgerPlugin } from "#lib/domains/auth/ledger-plugin.server.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { createLogger } from "#lib/server/logger.ts";

type SendAuthMail = (email: string, url: string, userName?: string) => Promise<unknown>;

type OAuthKeys = { id?: string | undefined; secret?: string | undefined };

export type AuthDeps = {
  db: Db;
  secret: string;
  baseURL: string;
  email: AlertSender & { sendPasswordReset: SendAuthMail; sendEmailVerification: SendAuthMail };
  google?: OAuthKeys | undefined;
  github?: OAuthKeys | undefined;
  trustedProxies?: string | undefined;
  passwordBreachCheck?: boolean | undefined;
};

const DEFAULT_TRUSTED_PROXIES = ["127.0.0.1", "::1"];

const logger = createLogger("auth");

function parseTrustedProxies(value: string | undefined): string[] {
  const entries = (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  return entries.length > 0 ? entries : DEFAULT_TRUSTED_PROXIES;
}

function socialProviders({ google, github }: AuthDeps) {
  return {
    ...(google?.id && google.secret
      ? { google: { clientId: google.id, clientSecret: google.secret, prompt: "select_account" as const } }
      : {}),
    ...(github?.id && github.secret ? { github: { clientId: github.id, clientSecret: github.secret } } : {}),
  };
}

function requestClientAddress(): string {
  try {
    return getRequestEvent().locals.clientAddress ?? "";
  } catch {
    return "";
  }
}

async function flagBanEvasion(db: Db, userId: string, email: string): Promise<void> {
  const { detectBanEvasion } = await import("#lib/server/security/ban-evasion.ts");
  const result = await detectBanEvasion(db, email, requestClientAddress());
  if (!result.flagged) return;
  const { writeAuditLog } = await import("#lib/server/audit.ts");
  await writeAuditLog(db, {
    action: "user.ban_evasion_detected",
    entityId: userId,
    entityType: "user",
    metadata: { email, matches: result.matches },
    userId,
  }).catch(() => {});
}

async function onUserCreated(db: Db, created: { id: string; email: string }): Promise<void> {
  const { indexUser } = await import("#lib/server/search/indexer.ts");
  await indexUser(db, created.id).catch((error) =>
    logger.error("Failed to index new user", { error, userId: created.id }),
  );
  if (!created.email) return;
  try {
    await flagBanEvasion(db, created.id, created.email);
  } catch (error) {
    logger.error("Ban evasion detection failed", { error, userId: created.id });
  }
}

const userFields = {
  banExpiresAt: { input: false, required: false, type: "date" },
  banReason: { input: false, required: false, type: "string" },
  bio: { input: true, required: false, type: "string" },
  deletedAt: { input: false, required: false, type: "date" },
  displayName: { input: true, required: false, type: "string" },
  lastLoginAt: { input: false, required: false, type: "date" },
  onboardingCompleted: { input: false, required: false, type: "boolean" },
  onboardingStep: { input: false, required: false, type: "number" },
  profileSlug: { input: false, required: false, type: "string" },
  role: { defaultValue: "user", input: false, required: false, type: ["user", "admin"] },
  status: { defaultValue: "active", input: false, required: false, type: ["active", "suspended", "deactivated"] },
  termsAcceptedAt: { input: false, required: false, type: "date" },
  termsAcceptedVersion: { input: false, required: false, type: "string" },
  timezone: { input: true, required: false, type: "string" },
} satisfies NonNullable<NonNullable<BetterAuthOptions["user"]>["additionalFields"]>;

export function createAuth(deps: AuthDeps) {
  return betterAuth({
    account: {
      accountLinking: {
        allowDifferentEmails: false,
        enabled: true,
        trustedProviders: ["google", "github", "email-password"],
      },
      encryptOAuthTokens: true,
    },
    advanced: {
      database: { generateId: () => uuidv7() },
      defaultCookieAttributes: { httpOnly: true, path: "/", sameSite: "lax" },
      ipAddress: {
        ipAddressHeaders: ["x-forwarded-for"],
        trustedProxies: parseTrustedProxies(deps.trustedProxies),
      },
    },
    baseURL: deps.baseURL,
    database: drizzleAdapter(deps.db, { provider: "sqlite" }),
    databaseHooks: {
      user: { create: { after: (created) => onUserCreated(deps.db, created) } },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ url, user }) => {
        await deps.email.sendPasswordReset(user.email, url, user.name ?? undefined);
      },
    },
    emailVerification: {
      sendVerificationEmail: async ({ url, user }) => {
        await deps.email.sendEmailVerification(user.email, url, user.name ?? undefined);
      },
    },
    plugins: [
      passkey({ origin: deps.baseURL, rpID: new URL(deps.baseURL).hostname, rpName: "Vibekit" }),
      twoFactor({
        issuer: "Vibekit",
        totpOptions: { digits: 6, period: 30 },
        trustDeviceMaxAge: 30 * 24 * 60 * 60,
      }),
      ledgerPlugin({ db: deps.db, email: deps.email }),
      ...(deps.passwordBreachCheck ? [breachPlugin()] : []),
      // why: Better Auth only forwards cookies from plugins listed before sveltekitCookies, so it must stay last.
      sveltekitCookies(getRequestEvent),
    ],
    rateLimit: {
      customRules: {
        "/request-password-reset": { max: 3, window: 600 },
        "/get-session": { max: 300, window: 60 },
        "/reset-password": { max: 5, window: 600 },
        "/sign-in/email": { max: 5, window: 60 },
        "/sign-up/email": { max: 3, window: 60 },
      },
      enabled: process.env.NODE_ENV !== "test",
      max: 20,
      storage: "database",
      window: 60,
    },
    secret: deps.secret,
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    socialProviders: socialProviders(deps),
    user: { additionalFields: userFields },
  });
}
