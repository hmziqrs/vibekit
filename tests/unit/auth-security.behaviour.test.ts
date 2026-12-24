import { deps } from "#root/tests/http/gateway-harness.ts";
import { alertsTo, Browser, enrol, eventsOf, register, signedIn, userByEmail } from "#root/tests/http/auth-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { createAuth } from "#lib/domains/auth/instance.server.ts";
import { recordFailedAttempt } from "#lib/server/auth-lockout.ts";
import * as tables from "#lib/server/db/tables/index.ts";
import { EmailService } from "#lib/server/email/index.ts";
import { renderSecurityAlert, type SecurityAlertData } from "#lib/server/email/templates/security-alert.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

function productionAuth() {
  const previous = process.env["NODE_ENV"];
  process.env["NODE_ENV"] = "production";
  const auth = createAuth({
    db: createTestDb(),
    secret: "test-secret-that-is-long-enough-for-better-auth",
    baseURL: "http://localhost:4173",
    email: new EmailService({ send: () => Promise.resolve({ ok: true, delivered: [] }) }, "http://localhost:4173"),
  });
  process.env["NODE_ENV"] = previous;
  return auth;
}

const { options } = productionAuth();
const rules = options.rateLimit.customRules;

function attemptsFor(email: string) {
  return deps.db.select().from(tables.loginAttempt).where(eq(tables.loginAttempt.id, email)).get();
}

async function lockMinutes(email: string) {
  await recordFailedAttempt(deps.db, email);
  return Math.round(((attemptsFor(email)?.lockedUntil?.getTime() ?? 0) - Date.now()) / 60_000);
}

async function failSignIn(email: string, times: number) {
  for (let attempt = 0; attempt < times; attempt++) await new Browser().signIn(email, "wrong-password-entirely");
}

describe("auth rate limit settings", () => {
  it("enables rate limiting", () => {
    expect(options.rateLimit.enabled).toBe(true);
  });

  it("keeps the counters in the database", () => {
    expect(options.rateLimit.storage).toBe("database");
  });

  it("limits sign-in to five a minute", () => {
    expect(rules["/sign-in/email"]).toEqual({ max: 5, window: 60 });
  });

  it("limits sign-up to three a minute", () => {
    expect(rules["/sign-up/email"]).toEqual({ max: 3, window: 60 });
  });

  it("limits both password reset endpoints over ten minutes", () => {
    expect(rules).toMatchObject({
      "/request-password-reset": { max: 3, window: 600 },
      "/reset-password": { max: 5, window: 600 },
    });
  });
});

describe("session cookies", () => {
  it("are httpOnly, lax and site wide", async () => {
    const { email } = await register();
    const response = await new Browser().signIn(email);
    const cookie = response.headers.getSetCookie().find((value) => value.includes("session_token")) ?? "";
    expect(cookie).toMatch(/; HttpOnly/i);
    expect(cookie).toMatch(/; SameSite=Lax/i);
    expect(cookie).toMatch(/; Path=\/(;|$)/i);
  });

  it("leave the Secure flag to the base URL", async () => {
    const { email } = await register();
    const response = await new Browser().signIn(email);
    expect(response.headers.getSetCookie().join("\n")).not.toMatch(/; Secure/i);
  });
});

describe("cross-site requests", () => {
  it.each(["POST", "DELETE"])("refuses a %s that carries a session from another origin", async (method) => {
    const { browser } = await signedIn();
    const response = await browser.request("/api/orgs", method, { name: "Evil" }, { origin: "https://evil.example" });
    expect(response.status).toBe(403);
  });
});

describe("suspended user enforcement", () => {
  async function suspendedSession() {
    const account = await signedIn();
    deps.db.update(tables.user).set({ status: "suspended" }).where(eq(tables.user.id, account.id)).run();
    return account;
  }

  it("checks the account status on every request", async () => {
    const { browser } = await suspendedSession();
    const response = await browser.request("/api/orgs");
    expect([401, 403]).toContain(response.status);
  });

  it("does not hand a suspended session to pages", async () => {
    const { browser } = await suspendedSession();
    expect(await browser.sessionUser()).toBeNull();
  });

  it("deletes sessions when an admin suspends a user", async () => {
    const admin = await signedIn({ role: "admin" });
    await enrol(admin.browser);
    const member = await signedIn();
    const response = await admin.browser.request(`/api/admin/users/${member.id}`, "PATCH", { status: "suspended" });
    expect(response.status).toBe(200);
    expect(deps.db.select().from(tables.session).where(eq(tables.session.userId, member.id)).all()).toHaveLength(0);
  });
});

describe("brute-force lockout", () => {
  it("records a failed sign-in against the address", async () => {
    const { email } = await register();
    await failSignIn(email, 1);
    expect(attemptsFor(email)?.attemptCount).toBe(1);
  });

  it("answers 429 once the account is locked", async () => {
    const { email } = await register();
    await failSignIn(email, 5);
    expect((await new Browser().signIn(email)).status).toBe(429);
  });

  it("records successful and failed sign-ins", async () => {
    const { email, id } = await register();
    await failSignIn(email, 1);
    await new Browser().signIn(email);
    expect(eventsOf(id, "login").length).toBeGreaterThan(0);
    const failed = deps.db
      .select()
      .from(tables.securityEvent)
      .where(eq(tables.securityEvent.eventType, "login_failed"));
    expect(JSON.stringify(failed.all())).toContain(email);
  });
});

describe("login_attempt table", () => {
  it("counts attempts per address", async () => {
    const email = "schema@example.com";
    await recordFailedAttempt(deps.db, email);
    await recordFailedAttempt(deps.db, email);
    expect(attemptsFor(email)).toMatchObject({ id: email, attemptCount: 2, lockedUntil: null });
  });

  it("stores the lock end and the last attempt time", async () => {
    const email = "columns@example.com";
    for (let count = 0; count < 5; count++) await recordFailedAttempt(deps.db, email);
    const row = attemptsFor(email);
    expect(row?.lockedUntil).toBeInstanceOf(Date);
    expect(row?.lastAttemptAt).toBeInstanceOf(Date);
  });
});

describe("progressive backoff", () => {
  it("starts at five minutes on the fifth failure", async () => {
    const email = "base@example.com";
    for (let count = 0; count < 4; count++) await recordFailedAttempt(deps.db, email);
    expect(await lockMinutes(email)).toBe(5);
  });

  it("doubles with each further failure", async () => {
    const email = "double@example.com";
    for (let count = 0; count < 5; count++) await recordFailedAttempt(deps.db, email);
    expect([await lockMinutes(email), await lockMinutes(email)]).toEqual([10, 20]);
  });
});

describe("security alert emails", () => {
  it("mails an alert when an account locks", async () => {
    const { email } = await register();
    await failSignIn(email, 5);
    expect(alertsTo(email, "account locked")).toBeGreaterThan(0);
  });

  it("mails an alert for a sign-in from a new device", async () => {
    const { browser, email, id } = await register();
    await browser.signIn(email);
    await new Browser("192.0.2.77").request(
      "/api/auth/sign-in/email",
      "POST",
      { email, password: "correct-horse-battery-staple" },
      { "user-agent": "another-device" },
    );
    expect(eventsOf(id, "new_device").length).toBeGreaterThan(0);
    expect(alertsTo(email, "new device")).toBeGreaterThan(0);
  });

  it("mails an alert when the password changes", async () => {
    const { browser, email } = await signedIn();
    const response = await browser.post("/api/auth/change-password", {
      currentPassword: "correct-horse-battery-staple",
      newPassword: "another-long-passphrase-42",
    });
    expect(response.status).toBe(200);
    expect(alertsTo(email, "password change")).toBe(1);
  });

  it("mails an alert when two-factor settings change", async () => {
    const { browser, email } = await signedIn();
    await enrol(browser);
    expect(alertsTo(email, "two factor change")).toBeGreaterThan(0);
    expect(userByEmail(email).twoFactorEnabled).toBe(true);
  });

  it.each([
    ["account_locked", "Your account was locked"],
    ["new_device", "A new device signed in"],
    ["password_change", "Your password was changed"],
    ["two_factor_change", "Two-factor authentication settings were changed"],
  ] satisfies [SecurityAlertData["eventType"], string][])("renders the %s alert", (eventType, sentence) => {
    const mail = renderSecurityAlert({ eventType, eventTime: "now" });
    expect(mail.text).toContain(sentence);
    expect(mail.html).toContain(sentence);
  });

  it("delivers an alert through the email service", async () => {
    const delivered: string[] = [];
    const service = new EmailService(
      {
        send: (message) => {
          delivered.push(message.subject);
          return Promise.resolve({ ok: true, delivered: [message.subject] });
        },
      },
      "http://localhost:4173",
    );
    await service.sendSecurityAlert("ann@example.com", { eventType: "new_device", eventTime: "now" });
    expect(delivered).toEqual(["Security alert: new device"]);
  });
});
