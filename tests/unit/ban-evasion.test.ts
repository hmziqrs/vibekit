import { describe, expect, it } from "bun:test";

import { user } from "#lib/server/db/tables/index.ts";
import { detectBanEvasion } from "#lib/domains/auth/ban-evasion.server.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

function banned(email: string) {
  const db = createTestDb();
  db.insert(user).values({ id: "banned", name: "B", email, status: "suspended", banReason: "spam" }).run();
  return db;
}

describe("detectBanEvasion", () => {
  it("returns no matches when no banned users exist", async () => {
    const result = await detectBanEvasion(createTestDb(), "new@example.com", "1.2.3.4");
    expect(result).toEqual({ flagged: false, matches: [] });
  });

  it("flags same local part with different domain", async () => {
    const result = await detectBanEvasion(banned("john@gmail.com"), "john+1@gmail.com", "1.2.3.4");
    expect(result.flagged).toBe(true);
    expect(result.matches.map((match) => match.matchType)).toEqual(["email_local"]);
  });

  it("detects domain-level match without flagging", async () => {
    const result = await detectBanEvasion(banned("badguy@evilcorp.com"), "different@evilcorp.com", "1.2.3.4");
    expect(result.flagged).toBe(false);
    expect(result.matches.map((match) => match.matchType)).toEqual(["email_domain"]);
  });

  it("returns empty for malformed email", async () => {
    const result = await detectBanEvasion(banned("john@gmail.com"), "not-an-email", "1.2.3.4");
    expect(result).toEqual({ flagged: false, matches: [] });
  });
});
