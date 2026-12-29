import { and, eq, like } from "drizzle-orm";

import type { Db } from "#lib/server/db/client.server.ts";
import { verification } from "#lib/server/db/tables/index.ts";

const TRUST_DEVICE_IDENTIFIERS = "trust-device-%";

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
