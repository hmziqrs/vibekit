import { createUser, deps } from "#root/tests/http/gateway-harness.ts";
import { Browser, PASSWORD, userByEmail } from "#root/tests/http/auth-client.ts";
import { describe, expect, it } from "bun:test";
import { and, eq } from "drizzle-orm";

import * as tables from "#lib/server/db/tables/index.ts";
import { detectBanEvasion } from "#lib/domains/auth/ban-evasion.server.ts";

function suspend(email: string, banExpiresAt: Date | null = null): void {
  const id = createUser({ status: "suspended" });
  deps.db.update(tables.user).set({ email, banExpiresAt }).where(eq(tables.user.id, id)).run();
}

describe("ban evasion", () => {
  it("flags a new address that reuses a banned local part", async () => {
    suspend("mallory@evasion.example");
    const result = await detectBanEvasion(deps.db, "mallory+again@evasion.example", "203.0.113.1");
    expect(result.flagged).toBe(true);
  });

  it("ignores a ban that has expired", async () => {
    suspend("trent@evasion.example", new Date(Date.now() - 60_000));
    const result = await detectBanEvasion(deps.db, "trent+again@evasion.example", "203.0.113.1");
    expect(result.flagged).toBe(false);
  });

  it("audits a flagged sign-up", async () => {
    suspend("eve@signup.example");
    const email = "eve+2@signup.example";
    const response = await new Browser().post("/api/auth/sign-up/email", { name: "Eve", email, password: PASSWORD });
    expect(response.status).toBe(200);
    const audited = deps.db
      .select()
      .from(tables.auditLog)
      .where(
        and(
          eq(tables.auditLog.action, "user.ban_evasion_detected"),
          eq(tables.auditLog.entityId, userByEmail(email).id),
        ),
      )
      .all();
    expect(audited).toHaveLength(1);
  });
});
