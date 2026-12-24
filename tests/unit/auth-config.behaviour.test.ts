import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { createAuth, type AuthDeps } from "#lib/domains/auth/instance.server.ts";
import * as tables from "#lib/server/db/tables/index.ts";
import { EmailService } from "#lib/server/email/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const BASE_URL = "http://localhost:4173";
const SECRET = "test-secret-that-is-long-enough-for-better-auth";
const PASSWORD = "correct-horse-battery-staple";

const mails: { kind: string; to: string; url: string; name: string | undefined }[] = [];
const sent = (kind: string) => (to: string, url: string, name?: string) => {
  mails.push({ kind, to, url, name });
  return Promise.resolve();
};

const silent = new EmailService({ send: () => Promise.resolve({ ok: true, delivered: [] }) }, BASE_URL);

function authWith(overrides: Partial<AuthDeps> = {}) {
  const db = createTestDb();
  const auth = createAuth({
    db,
    secret: SECRET,
    baseURL: BASE_URL,
    email: {
      sendPasswordReset: sent("reset"),
      sendEmailVerification: sent("verify"),
      sendSecurityAlert: (to, data) => silent.sendSecurityAlert(to, data),
    },
    ...overrides,
  });
  return { auth, db };
}

async function signUp(account = authWith()) {
  const email = `person-${Bun.randomUUIDv7()}@example.com`;
  const { user } = await account.auth.api.signUpEmail({ body: { name: "Ann", email, password: PASSWORD } });
  const row = account.db.select().from(tables.user).where(eq(tables.user.id, user.id)).get();
  return { ...account, email, userId: user.id, row };
}

const { auth } = authWith();
const { options } = auth;
const fields = options.user.additionalFields;
const pluginIds = options.plugins.map((plugin): string => plugin.id);

async function answersBeforeThrottle(path: string, body: Record<string, string>) {
  const previous = process.env["NODE_ENV"];
  process.env["NODE_ENV"] = "production";
  const limited = authWith().auth;
  process.env["NODE_ENV"] = previous;
  for (let allowed = 0; allowed < 30; allowed++) {
    const response = await limited.handler(
      new Request(`${BASE_URL}/api/auth${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: BASE_URL, "x-forwarded-for": "203.0.113.9" },
        body: JSON.stringify(body),
      }),
    );
    if (response.status === 429) return { allowed, wait: Number(response.headers.get("x-retry-after")) };
  }
  return { allowed: Number.POSITIVE_INFINITY, wait: 0 };
}

describe("auth instance", () => {
  it("builds a request handler and API from its dependencies", () => {
    expect(auth.handler).toBeFunction();
    expect(auth.api.getSession).toBeFunction();
  });

  it("builds separate instances over separate databases", async () => {
    const first = await signUp();
    const second = authWith();
    expect(second.db.select().from(tables.user).all()).toHaveLength(0);
    expect(first.db.select().from(tables.user).all()).toHaveLength(1);
  });

  it("gives new rows a UUID v7 identifier", async () => {
    const { userId } = await signUp();
    expect(userId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-/);
  });

  it("stores accounts through the SQLite adapter with safe defaults", async () => {
    const { row, userId, db } = await signUp();
    expect(row).toMatchObject({ role: "user", status: "active", emailVerified: false });
    const credential = db.select().from(tables.account).where(eq(tables.account.userId, userId)).get();
    expect(credential?.providerId).toBe("credential");
    expect(credential?.password).not.toBe(PASSWORD);
  });
});

describe("auth security options", () => {
  it("refuses sign-in until the address is verified", async () => {
    const account = await signUp();
    const attempt = account.auth.api.signInEmail({ body: { email: account.email, password: PASSWORD } });
    await expect(attempt).rejects.toMatchObject({ status: "FORBIDDEN" });
  });

  it("keeps the CSRF and origin checks on", () => {
    const advanced: Record<string, unknown> = options.advanced;
    expect(advanced["disableCSRFCheck"]).toBeUndefined();
    expect(advanced["disableOriginCheck"]).toBeUndefined();
  });

  it("sets httpOnly cookies", () => {
    expect(options.advanced.defaultCookieAttributes.httpOnly).toBe(true);
  });

  it("uses the lax same-site policy", () => {
    expect(options.advanced.defaultCookieAttributes.sameSite).toBe("lax");
  });

  it("encrypts OAuth tokens", () => {
    expect(options.account.encryptOAuthTokens).toBe(true);
  });

  it("signs with the secret it is given", () => {
    expect(options.secret).toBe(SECRET);
  });

  it("takes its base URL from its dependencies", () => {
    expect(options.baseURL).toBe(BASE_URL);
  });
});

describe("auth rate limiting", () => {
  it("is on outside tests and counts in the database", () => {
    const previous = process.env["NODE_ENV"];
    process.env["NODE_ENV"] = "production";
    const { rateLimit } = authWith().auth.options;
    process.env["NODE_ENV"] = previous;
    expect(rateLimit).toMatchObject({ enabled: true, storage: "database" });
  });

  it("allows five sign-ins a minute", async () => {
    const limit = await answersBeforeThrottle("/sign-in/email", { email: "a@example.com", password: PASSWORD });
    expect(limit.allowed).toBe(5);
  });

  it("allows three sign-ups a minute", async () => {
    const limit = await answersBeforeThrottle("/sign-up/email", { name: "A", email: "a@example.com", password: "x" });
    expect(limit.allowed).toBe(3);
  });

  it("allows three password reset requests in ten minutes", async () => {
    const limit = await answersBeforeThrottle("/request-password-reset", { email: "a@example.com" });
    expect(limit.allowed).toBe(3);
    expect(limit.wait).toBeGreaterThan(590);
  });

  it("allows five password resets in ten minutes", async () => {
    const limit = await answersBeforeThrottle("/reset-password", { newPassword: PASSWORD, token: "nope" });
    expect(limit.allowed).toBe(5);
    expect(limit.wait).toBeGreaterThan(590);
  });
});

describe("user additional fields", () => {
  it("defines the role as user or admin, defaulting to user", () => {
    expect(fields.role).toMatchObject({ type: ["user", "admin"], defaultValue: "user" });
  });

  it("defines the status, defaulting to active", () => {
    expect(fields.status).toMatchObject({ type: ["active", "suspended", "deactivated"], defaultValue: "active" });
  });

  it("defines onboardingCompleted as a boolean", () => {
    expect(fields.onboardingCompleted.type).toBe("boolean");
  });

  it("defines banExpiresAt as a date", () => {
    expect(fields.banExpiresAt.type).toBe("date");
  });

  it("defines banReason as a string", () => {
    expect(fields.banReason.type).toBe("string");
  });

  it("does not let sign-up choose a role or status", async () => {
    const account = authWith();
    const body = { name: "Eve", email: "eve@example.com", password: PASSWORD, role: "admin" };
    await account.auth.api.signUpEmail({ body }).catch(() => undefined);
    expect(
      account.db
        .select()
        .from(tables.user)
        .all()
        .map((row) => row.role),
    ).not.toContain("admin");
    expect([fields.role.input, fields.status.input]).toEqual([false, false]);
  });
});

describe("social providers", () => {
  const keys = { id: "client-id", secret: "client-secret" };

  it("offers Google only when both its credentials are present", () => {
    expect(authWith({ google: keys }).auth.options.socialProviders).toHaveProperty("google");
    expect(authWith({ google: { id: "client-id" } }).auth.options.socialProviders).not.toHaveProperty("google");
  });

  it("offers GitHub only when both its credentials are present", () => {
    expect(authWith({ github: keys }).auth.options.socialProviders).toHaveProperty("github");
    expect(authWith({ github: { secret: "client-secret" } }).auth.options.socialProviders).not.toHaveProperty("github");
  });

  it("asks Google to show the account chooser", () => {
    expect(authWith({ google: keys }).auth.options.socialProviders.google?.prompt).toBe("select_account");
  });
});

describe("auth plugins", () => {
  it("includes passkeys", () => {
    expect(pluginIds).toContain("passkey");
  });

  it("includes TOTP two-factor with six digits every thirty seconds", () => {
    const twoFactor = options.plugins.find((plugin) => plugin.id === "two-factor");
    expect(twoFactor).toMatchObject({ options: { totpOptions: { digits: 6, period: 30 } } });
  });

  it("forwards cookies to SvelteKit from the last plugin", () => {
    expect(pluginIds.at(-1)).toBe("sveltekit-cookies");
  });
});

describe("account linking", () => {
  const linking = options.account.accountLinking;

  it("is enabled", () => {
    expect(linking.enabled).toBe(true);
  });

  it("refuses accounts with a different address", () => {
    expect(linking.allowDifferentEmails).toBe(false);
  });

  it("trusts Google, GitHub and email with password", () => {
    expect(linking.trustedProviders).toEqual(["google", "github", "email-password"]);
  });
});

describe("auth email", () => {
  const user = { id: "u1", email: "ann@example.com", name: "Ann", emailVerified: false };
  const stamped = { ...user, createdAt: new Date(), updatedAt: new Date() };

  it("sends the password reset link through the email service", async () => {
    mails.length = 0;
    await options.emailAndPassword.sendResetPassword({ user: stamped, url: "http://x/reset", token: "t" });
    expect(mails).toEqual([{ kind: "reset", to: "ann@example.com", url: "http://x/reset", name: "Ann" }]);
  });

  it("sends the verification link through the email service on sign-up", async () => {
    mails.length = 0;
    const account = await signUp();
    expect(mails.map((mail) => [mail.kind, mail.to])).toEqual([["verify", account.email]]);
    expect(mails[0]?.url).toContain("/verify-email?token=");
  });
});
