import { eq } from "drizzle-orm";

import { reserveAttempt } from "#lib/domains/auth/lockout.server.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { loginAttempt } from "#lib/server/db/tables/index.ts";

export function failAttempt(db: Db, email: string) {
  db.update(loginAttempt).set({ lockedUntil: null }).where(eq(loginAttempt.id, email)).run();
  const reserved = reserveAttempt(db, email);
  if (reserved.lockedUntil) throw new Error("the attempt was refused");
  return { attemptCount: reserved.attemptCount, lockedOut: reserved.lockedOut };
}
