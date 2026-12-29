import { and, eq, gt, isNull, ne, or } from "drizzle-orm";

import type { Db } from "#lib/server/db/client.server.ts";
import { user } from "#lib/server/db/tables/index.ts";

const RECENT_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

interface BanEvasionResult {
  flagged: boolean;
  matches: {
    bannedEmail: string;
    bannedReason: string | null;
    matchType: "email_domain" | "email_local";
  }[];
}

export async function detectBanEvasion(db: Db, newEmail: string, _newIp: string): Promise<BanEvasionResult> {
  const matches: BanEvasionResult["matches"] = [];

  const [localPart, domain] = newEmail.split("@");
  if (!domain) return { flagged: false, matches };

  const recent = new Date(Date.now() - RECENT_DAYS * DAY_MS);

  const bannedUsers = await db
    .select({ banReason: user.banReason, email: user.email })
    .from(user)
    .where(
      and(
        eq(user.status, "suspended"),
        or(isNull(user.banExpiresAt), gt(user.banExpiresAt, new Date())),
        gt(user.createdAt, recent),
        ne(user.email, newEmail),
      ),
    )
    .limit(50);

  for (const banned of bannedUsers) {
    const [bannedLocal, bannedDomain] = banned.email.split("@");

    if (bannedDomain === domain && bannedLocal) {
      const sameLocal = localPart?.split("+")[0] === bannedLocal.split("+")[0];
      matches.push({
        bannedEmail: banned.email,
        bannedReason: banned.banReason,
        matchType: sameLocal ? "email_local" : "email_domain",
      });
    }
  }

  return {
    flagged: matches.some((m) => m.matchType === "email_local"),
    matches,
  };
}
