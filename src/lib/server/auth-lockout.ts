import { eq, lt } from "drizzle-orm";

import type { Db, Transaction } from "#lib/server/db/client.server.ts";
import { loginAttempt } from "#lib/server/db/tables/index.ts";

const MAX_ATTEMPTS = 5;
const BASE_LOCKOUT_MS = 5 * 60 * 1000;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOCKOUT_MS = 24 * 60 * 60 * 1000;

export interface LockoutStatus {
  locked: boolean;
  remainingAttempts: number;
  lockedUntil: Date | null;
}

export async function checkLockout(db: Db, email: string): Promise<LockoutStatus> {
  const [row] = await db.select().from(loginAttempt).where(eq(loginAttempt.id, email));

  if (!row) {
    return { locked: false, remainingAttempts: MAX_ATTEMPTS, lockedUntil: null };
  }

  const now = new Date();

  if (row.lockedUntil && row.lockedUntil < now) {
    return { locked: false, remainingAttempts: MAX_ATTEMPTS, lockedUntil: null };
  }

  if (row.lockedUntil) {
    return { locked: true, remainingAttempts: 0, lockedUntil: row.lockedUntil };
  }

  return {
    locked: false,
    remainingAttempts: Math.max(0, MAX_ATTEMPTS - row.attemptCount),
    lockedUntil: null,
  };
}

const IMMEDIATE = { behavior: "immediate" } as const;

function countAttempt(tx: Transaction, email: string, now: Date): { attemptCount: number; lockedOut: boolean } {
  const existing = tx.select().from(loginAttempt).where(eq(loginAttempt.id, email)).get();

  if (!existing) {
    tx.insert(loginAttempt).values({ attemptCount: 1, id: email, lastAttemptAt: now }).run();
    return { attemptCount: 1, lockedOut: false };
  }

  const windowStart = new Date(now.getTime() - ATTEMPT_WINDOW_MS);
  if (existing.lastAttemptAt < windowStart) {
    tx.update(loginAttempt)
      .set({ attemptCount: 1, lastAttemptAt: now, lockedUntil: null })
      .where(eq(loginAttempt.id, email))
      .run();
    return { attemptCount: 1, lockedOut: false };
  }

  const newCount = existing.attemptCount + 1;
  const lockoutMs = Math.min(BASE_LOCKOUT_MS * 2 ** (newCount - MAX_ATTEMPTS), MAX_LOCKOUT_MS);
  const lockoutUntil = newCount >= MAX_ATTEMPTS ? new Date(now.getTime() + lockoutMs) : null;

  tx.update(loginAttempt)
    .set({ attemptCount: newCount, lastAttemptAt: now, lockedUntil: lockoutUntil })
    .where(eq(loginAttempt.id, email))
    .run();

  return { attemptCount: newCount, lockedOut: lockoutUntil !== null };
}

export function recordFailedAttempt(db: Db, email: string): Promise<{ attemptCount: number; lockedOut: boolean }> {
  return Promise.resolve(db.transaction((tx) => countAttempt(tx, email, new Date()), IMMEDIATE));
}

export type Reservation = { lockedUntil: Date } | { lockedUntil: null; attemptCount: number; lockedOut: boolean };

export function reserveAttempt(db: Db, email: string): Reservation {
  return db.transaction((tx): Reservation => {
    const now = new Date();
    const row = tx.select().from(loginAttempt).where(eq(loginAttempt.id, email)).get();
    if (row?.lockedUntil && row.lockedUntil >= now) return { lockedUntil: row.lockedUntil };
    return { lockedUntil: null, ...countAttempt(tx, email, now) };
  }, IMMEDIATE);
}

export async function resetAttempts(db: Db, email: string): Promise<void> {
  await db
    .update(loginAttempt)
    .set({ attemptCount: 0, lastAttemptAt: new Date(), lockedUntil: null })
    .where(eq(loginAttempt.id, email));
}

export async function clearLockout(db: Db, email: string): Promise<void> {
  await db.delete(loginAttempt).where(eq(loginAttempt.id, email));
}

export async function cleanupExpiredAttempts(db: Db): Promise<void> {
  await db.delete(loginAttempt).where(lt(loginAttempt.lockedUntil, new Date()));
}
