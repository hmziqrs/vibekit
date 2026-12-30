import { and, eq, gt, inArray, isNull, ne, desc, lt } from "drizzle-orm";

import { MAX_SESSIONS } from "#lib/domains/auth/contract.ts";
import { transact, type Db, type Transaction } from "#lib/server/db/client.server.ts";
import { session, user, loginAttempt } from "#lib/server/db/tables/index.ts";

export { listTrustedDevices, revokeAllTrustedDevices, revokeTrustedDevice } from "./trusted-devices.server.ts";

export interface AlertRecipient {
  id: string;
  email: string;
  name: string;
}

const recipient = { id: user.id, email: user.email, name: user.name };

export function findRecipientByEmail(db: Db, email: string): AlertRecipient | undefined {
  return db.select(recipient).from(user).where(eq(user.email, email)).get();
}

export function findRecipientById(db: Db, userId: string): AlertRecipient | undefined {
  return db.select(recipient).from(user).where(eq(user.id, userId)).get();
}

export function isSuspended(db: Db, email: string): boolean {
  return db.select({ status: user.status }).from(user).where(eq(user.email, email)).get()?.status === "suspended";
}

export function knownSessionAddresses(db: Db, userId: string, newSessionId: string) {
  return db
    .select({ ipAddress: session.ipAddress })
    .from(session)
    .where(and(eq(session.userId, userId), ne(session.id, newSessionId)))
    .all();
}

export function setSessionOrigin(db: Db, sessionId: string, ipAddress: string, userAgent: string | null): void {
  db.update(session).set({ ipAddress, userAgent }).where(eq(session.id, sessionId)).run();
}

export function capSessions(db: Db, userId: string): void {
  const excess = db
    .select({ id: session.id })
    .from(session)
    .where(and(eq(session.userId, userId), gt(session.expiresAt, new Date())))
    .orderBy(desc(session.createdAt), desc(session.id))
    .all()
    .slice(MAX_SESSIONS)
    .map((entry) => entry.id);
  if (excess.length === 0) return;
  db.delete(session).where(inArray(session.id, excess)).run();
}

export function findSessionToken(db: Db, sessionId: string): string | undefined {
  return db.select({ token: session.token }).from(session).where(eq(session.id, sessionId)).get()?.token;
}

export function findImpersonationTarget(db: Db, userId: string) {
  return db
    .select({ id: user.id, email: user.email, name: user.name, role: user.role })
    .from(user)
    .where(and(eq(user.id, userId), isNull(user.deletedAt)))
    .get();
}

export function purgeLoginAttempts(db: Db, cutoff: Date): number {
  return transact(db, (tx) =>
    tx.delete(loginAttempt).where(lt(loginAttempt.lastAttemptAt, cutoff)).returning({ id: loginAttempt.id }).all(),
  ).length;
}

export function deleteUserSessions(tx: Transaction, userId: string): void {
  tx.delete(session).where(eq(session.userId, userId)).run();
}
