import { deps } from "#root/tests/http/gateway-harness.ts";
import { alertsTo, Browser, PASSWORD, register, uniqueEmail, userByEmail } from "#root/tests/http/auth-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { checkLockout, cleanupExpiredAttempts, recordFailedAttempt } from "#lib/server/auth-lockout.ts";
import * as tables from "#lib/server/db/tables/index.ts";

async function fail(email: string, times: number) {
  for (let attempt = 0; attempt < times; attempt++) {
    expect((await new Browser().signIn(email, "wrong-password-entirely")).status).toBe(401);
  }
}

function attemptsFor(email: string) {
  return deps.db.select().from(tables.loginAttempt).where(eq(tables.loginAttempt.id, email)).get();
}

describe("sign-in lockout", () => {
  it("answers 429 with Retry-After once five sign-ins have failed", async () => {
    const { email } = await register();
    await fail(email, 5);
    const response = await new Browser().signIn(email, PASSWORD);
    expect(response.status).toBe(429);
    const wait = Number(response.headers.get("retry-after"));
    expect(wait).toBeGreaterThan(290);
    expect(wait).toBeLessThanOrEqual(300);
    const message = "Too many failed attempts. Try again in 5 minute(s).";
    const error = { code: "rate_limited", message, status: 429, details: { reason: "account_locked" } };
    expect(await response.json()).toEqual({ error, message });
    expect(alertsTo(email, "account locked")).toBe(2);
  });

  it("does not extend the lock on a locked attempt", async () => {
    const { email } = await register();
    await fail(email, 5);
    const before = attemptsFor(email);
    await new Browser().signIn(email);
    expect(attemptsFor(email)).toEqual(before);
  });

  it("mails nobody for an address without an account", async () => {
    const email = uniqueEmail("ghost");
    await fail(email, 5);
    expect((await new Browser().signIn(email)).status).toBe(429);
    expect(alertsTo(email, "account locked")).toBe(0);
  });

  it("counts form-encoded sign-ins against the same lock", async () => {
    const { email } = await register();
    const attempt = (password: string) =>
      new Browser().request("/api/auth/sign-in/email", "POST", new URLSearchParams({ email, password }).toString(), {
        "content-type": "application/x-www-form-urlencoded",
      });
    for (let count = 0; count < 5; count++) expect((await attempt("wrong-password-entirely")).status).toBe(401);
    expect((await attempt(PASSWORD)).status).toBe(429);
  });

  it("clears the count on a successful sign-in", async () => {
    const { email } = await register();
    await fail(email, 4);
    expect((await new Browser().signIn(email.toUpperCase())).status).toBe(200);
    expect(attemptsFor(email)?.attemptCount).toBe(0);
  });

  it("refuses a suspended account before the password is checked and does not count it", async () => {
    const { email } = await register();
    deps.db
      .update(tables.user)
      .set({ status: "suspended" })
      .where(eq(tables.user.id, userByEmail(email).id))
      .run();
    const response = await new Browser().signIn(email);
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      error: { code: "forbidden", message: "This account has been suspended.", details: { reason: "account_banned" } },
    });
    expect(attemptsFor(email)).toBeUndefined();
  });

  it("doubles the lock and reports the stored end", async () => {
    const email = uniqueEmail("backoff");
    for (let count = 0; count < 6; count++) await recordFailedAttempt(deps.db, email);
    const { lockedUntil } = await checkLockout(deps.db, email);
    const minutes = Math.ceil(((lockedUntil?.getTime() ?? 0) - Date.now()) / 60_000);
    expect(minutes).toBe(10);
  });

  it("never locks for longer than 24 hours", async () => {
    const email = uniqueEmail("capped");
    for (let count = 0; count < 24; count++) await recordFailedAttempt(deps.db, email);
    const { lockedUntil } = await checkLockout(deps.db, email);
    const minutes = Math.ceil(((lockedUntil?.getTime() ?? 0) - Date.now()) / 60_000);
    expect(minutes).toBe(24 * 60);
  });

  it("removes expired locks on bun:sqlite", async () => {
    const email = uniqueEmail("expired");
    const past = new Date(Date.now() - 60_000);
    deps.db
      .insert(tables.loginAttempt)
      .values({ id: email, attemptCount: 5, lastAttemptAt: past, lockedUntil: past })
      .run();
    await cleanupExpiredAttempts(deps.db);
    expect(attemptsFor(email)).toBeUndefined();
  });
});
