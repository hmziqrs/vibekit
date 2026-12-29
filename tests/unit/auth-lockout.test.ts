import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { checkLockout, resetAttempts, type LockoutStatus } from "#lib/domains/auth/lockout.server.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { loginAttempt } from "#lib/server/db/tables/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";
import { failAttempt } from "#root/tests/helpers/failed-attempt.ts";

const EMAIL = "ann@example.com";
const WINDOW_MS = 15 * 60 * 1000;

function failed(times: number, db = createTestDb()) {
  let last = { attemptCount: 0, lockedOut: false };
  for (let count = 0; count < times; count++) last = failAttempt(db, EMAIL);
  return { db, last };
}

function age(db: Db, fields: Partial<typeof loginAttempt.$inferInsert>) {
  db.update(loginAttempt).set(fields).where(eq(loginAttempt.id, EMAIL)).run();
}

const rows = (db: Db) => db.select().from(loginAttempt).all();

describe("lockout state transitions", () => {
  it("allows access when no previous attempts exist", async () => {
    const status: LockoutStatus = await checkLockout(createTestDb(), EMAIL);
    expect(status).toMatchObject({ locked: false, lockedUntil: null });
  });

  it("allows access when under max attempts", async () => {
    const { db } = failed(3);
    expect(await checkLockout(db, EMAIL)).toEqual({ locked: false, remainingAttempts: 2, lockedUntil: null });
  });

  it("locks after reaching max attempts", async () => {
    const { db } = failed(5);
    const status = await checkLockout(db, EMAIL);
    expect(status.locked).toBe(true);
    expect(status.lockedUntil?.getTime() ?? 0).toBeGreaterThan(Date.now());
  });

  it("unlocks after the lockout expires", async () => {
    const { db } = failed(5);
    age(db, { lockedUntil: new Date(Date.now() - 1000) });
    expect((await checkLockout(db, EMAIL)).locked).toBe(false);
  });
});

describe("remaining attempts calculation", () => {
  it("shows 5 remaining with no attempts", async () => {
    expect((await checkLockout(createTestDb(), EMAIL)).remainingAttempts).toBe(5);
  });

  it("shows 1 remaining after 4 attempts", async () => {
    const { db } = failed(4);
    expect((await checkLockout(db, EMAIL)).remainingAttempts).toBe(1);
  });

  it("shows 0 remaining after 5 attempts", async () => {
    const { db } = failed(5);
    expect((await checkLockout(db, EMAIL)).remainingAttempts).toBe(0);
  });
});

describe("attempt window", () => {
  it("restarts the count when the last attempt is older than the window", () => {
    const { db } = failed(4);
    age(db, { lastAttemptAt: new Date(Date.now() - WINDOW_MS - 1000) });
    expect(failed(1, db).last).toEqual({ attemptCount: 1, lockedOut: false });
  });

  it("keeps counting inside the window", () => {
    const { db } = failed(4);
    age(db, { lastAttemptAt: new Date(Date.now() - 1000) });
    expect(failed(1, db).last.attemptCount).toBe(5);
  });
});

describe("lockout duration", () => {
  it("locks for 5 minutes from the fifth failure", async () => {
    const before = Date.now();
    const { db } = failed(5);
    const until = (await checkLockout(db, EMAIL)).lockedUntil?.getTime() ?? 0;
    expect(until).toBeGreaterThanOrEqual(before + 5 * 60 * 1000 - 1000);
    expect(until).toBeLessThanOrEqual(Date.now() + 5 * 60 * 1000);
  });
});

describe("auth-lockout operations", () => {
  it("looks up one address without affecting another", async () => {
    const { db } = failed(5);
    expect((await checkLockout(db, "bob@example.com")).locked).toBe(false);
  });

  it("records one row per address", () => {
    const { db } = failed(2);
    failAttempt(db, "bob@example.com");
    expect(rows(db).map((row) => [row.id, row.attemptCount])).toEqual([
      [EMAIL, 2],
      ["bob@example.com", 1],
    ]);
  });

  it("resets the count and lock", async () => {
    const { db } = failed(5);
    await resetAttempts(db, EMAIL);
    expect(await checkLockout(db, EMAIL)).toEqual({ locked: false, remainingAttempts: 5, lockedUntil: null });
  });

  it("supports the whole cycle of failure, check and reset", async () => {
    const { db } = failed(5);
    expect((await checkLockout(db, EMAIL)).locked).toBe(true);
    await resetAttempts(db, EMAIL);
    expect(failed(1, db).last.attemptCount).toBe(1);
  });

  it("describes a status with its three fields", async () => {
    const status = await checkLockout(createTestDb(), EMAIL);
    expect(Object.keys(status).toSorted()).toEqual(["locked", "lockedUntil", "remainingAttempts"]);
  });
});

describe("failed attempt lockedOut flag", () => {
  it("returns lockedOut false under max attempts", () => {
    expect(failed(4).last.lockedOut).toBe(false);
  });

  it("returns lockedOut true on the fifth attempt", () => {
    expect(failed(5).last.lockedOut).toBe(true);
  });
});
