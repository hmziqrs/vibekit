import type { Db } from "#lib/server/db/client.server.ts";
import { waitlistEntry } from "#lib/server/db/tables/mail.ts";

export function joinWaitlist(db: Db, input: { email: string; ipAddress: string | null }): void {
  db.insert(waitlistEntry)
    .values({ email: input.email.toLowerCase(), ipAddress: input.ipAddress })
    .onConflictDoNothing({ target: waitlistEntry.email })
    .run();
}
