import { verifyPassword } from "better-auth/crypto";
import { and, eq, like, isNotNull, lt } from "drizzle-orm";

import { REACTIVATION_WINDOW_MS } from "#lib/domains/users/contract.ts";
import { writeAuditLog } from "#lib/server/audit.ts";
import { transact, type Db } from "#lib/server/db/client.server.ts";
import { account, user, verification, auditLog } from "#lib/server/db/tables/index.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { createEmailService } from "#lib/server/email/index.ts";
import { BadRequestError } from "#lib/server/errors.ts";
import { CURRENT_TERMS_VERSION, needsTermsAcceptance } from "./terms.server.ts";

import { revokeAccess } from "./revoke-access.server.ts";
import { deindexAccount, indexAccount } from "./search.server.ts";

const TRUST_DEVICE_IDENTIFIERS = "trust-device-%";

function auditSelf(db: Db, action: string, userId: string): Promise<void> {
  return writeAuditLog(db, { action, entityId: userId, entityType: "user", userId });
}

export function emailOfUser(db: Db, userId: string): string | undefined {
  return db.select({ email: user.email }).from(user).where(eq(user.id, userId)).get()?.email;
}

export function imageOfUser(db: Db, userId: string): string | null | undefined {
  return db.select({ image: user.image }).from(user).where(eq(user.id, userId)).get()?.image;
}

export function setUserImage(db: Db, userId: string, image: string): void {
  db.update(user).set({ image }).where(eq(user.id, userId)).run();
}

export async function acceptTerms(db: Db, userId: string): Promise<void> {
  db.update(user)
    .set({ termsAcceptedAt: new Date(), termsAcceptedVersion: CURRENT_TERMS_VERSION })
    .where(eq(user.id, userId))
    .run();
  await auditSelf(db, "terms.accept", userId);
}

export function termsStatus(db: Db, userId: string): { currentVersion: string; needsAcceptance: boolean } {
  const row = db.select({ version: user.termsAcceptedVersion }).from(user).where(eq(user.id, userId)).get();
  return { currentVersion: CURRENT_TERMS_VERSION, needsAcceptance: needsTermsAcceptance(row?.version ?? null) };
}

export function onboardingState(db: Db, userId: string): { completed: boolean; step: number } {
  const row = db
    .select({ completed: user.onboardingCompleted, step: user.onboardingStep })
    .from(user)
    .where(eq(user.id, userId))
    .get();
  return { completed: row?.completed ?? false, step: row?.step ?? 0 };
}

export function saveOnboarding(
  db: Db,
  userId: string,
  { completed, step }: { completed?: boolean | undefined; step?: number | undefined },
): void {
  const updates = {
    ...(step === undefined ? {} : { onboardingStep: step }),
    ...(completed === undefined ? {} : { onboardingCompleted: completed }),
  };
  if (Object.keys(updates).length > 0) db.update(user).set(updates).where(eq(user.id, userId)).run();
}

export async function deleteAccount(deps: Deps, userId: string): Promise<void> {
  const { db, env } = deps;
  const owner = db.select({ email: user.email, name: user.name }).from(user).where(eq(user.id, userId)).get();
  transact(db, (tx) => {
    tx.update(user).set({ deletedAt: new Date() }).where(eq(user.id, userId)).run();
    revokeAccess(tx, userId);
  });
  await auditSelf(db, "account.delete", userId);
  await deindexAccount(db, userId);
  if (!owner) return;
  await createEmailService(deps.email, env.origin).sendAccountDeleted(owner.email, {
    reactivationUrl: new URL("/reactivate", env.origin).href,
    userName: owner.name,
  });
}

export async function deactivateAccount(db: Db, userId: string): Promise<void> {
  transact(db, (tx) => {
    tx.update(user).set({ status: "deactivated" }).where(eq(user.id, userId)).run();
    revokeAccess(tx, userId);
  });
  await auditSelf(db, "account.deactivate", userId);
}

export async function reactivateAccount(db: Db, email: string, password: string): Promise<void> {
  const found = db.select().from(user).where(eq(user.email, email)).get();
  if (!found?.deletedAt) throw new BadRequestError("No deleted account found with this email");
  if (Date.now() - found.deletedAt.getTime() > REACTIVATION_WINDOW_MS) {
    throw new BadRequestError("Account is past the 30-day reactivation window");
  }
  const credential = db
    .select({ password: account.password })
    .from(account)
    .where(and(eq(account.userId, found.id), eq(account.providerId, "credential")))
    .get();
  if (!credential?.password) throw new BadRequestError("No password set for this account");
  if (!(await verifyPassword({ hash: credential.password, password }))) {
    throw new BadRequestError("Invalid password");
  }
  const status = found.status === "suspended" ? "suspended" : "active";
  db.update(user).set({ deletedAt: null, status }).where(eq(user.id, found.id)).run();
  await auditSelf(db, "account.reactivate", found.id);
  await indexAccount(db, found.id);
}

function trustedBy(userId: string) {
  return and(eq(verification.value, userId), like(verification.identifier, TRUST_DEVICE_IDENTIFIERS));
}

export function listTrustedDevices(db: Db, userId: string) {
  return db
    .select({ createdAt: verification.createdAt, expiresAt: verification.expiresAt, id: verification.id })
    .from(verification)
    .where(trustedBy(userId))
    .all()
    .filter((device) => device.expiresAt.getTime() > Date.now())
    .map((device) => ({ ...device, ipAddress: null, userAgent: null }));
}

export function revokeTrustedDevice(db: Db, userId: string, deviceId: string): void {
  db.delete(verification)
    .where(and(eq(verification.id, deviceId), trustedBy(userId)))
    .run();
}

export function revokeAllTrustedDevices(db: Db, userId: string): number {
  return db.delete(verification).where(trustedBy(userId)).returning({ id: verification.id }).all().length;
}

export function expireBans(db: Db, now: Date): number {
  return transact(db, (tx) => {
    const unbanned = tx
      .update(user)
      .set({ banExpiresAt: null, banReason: null, status: "active" })
      .where(and(eq(user.status, "suspended"), isNotNull(user.banExpiresAt), lt(user.banExpiresAt, now)))
      .returning({ id: user.id })
      .all();
    for (const { id } of unbanned) {
      tx.insert(auditLog)
        .values({
          action: "user.unban",
          entityId: id,
          entityType: "user",
          metadata: JSON.stringify({ reason: "auto_expired" }),
          userId: null,
        })
        .run();
    }
    return unbanned;
  }).length;
}
