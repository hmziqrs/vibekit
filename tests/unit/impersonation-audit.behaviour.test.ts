import { deps } from "#root/tests/http/gateway-harness.ts";
import { register, signedIn } from "#root/tests/http/auth-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { auditLog } from "#lib/server/db/tables/index.ts";

describe("impersonate_start in the audit log", () => {
  it("records who was impersonated, by whom and why", async () => {
    const admin = await signedIn({ role: "admin", twoFactorEnabled: true });
    const target = await register();

    const response = await admin.browser.post(`/api/admin/users/${target.id}/impersonate`, { reason: "ticket 123" });
    expect(response.status).toBe(200);

    const entry = deps.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "user.impersonate_start"))
      .all()
      .find((row) => row.userId === admin.id);
    expect(entry?.entityType).toBe("impersonation_session");
    expect(JSON.parse(entry?.metadata ?? "{}")).toEqual({
      impersonationId: entry?.entityId,
      reason: "ticket 123",
      targetEmail: target.email,
      targetName: "Test Person",
      targetUserId: target.id,
    });
  });
});
