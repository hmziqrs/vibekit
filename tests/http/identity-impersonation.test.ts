import { deps } from "#root/tests/http/gateway-harness.ts";
import { register, sessionsOf, signedIn, type Browser } from "#root/tests/http/auth-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import * as tables from "#lib/server/db/tables/index.ts";

interface Started {
  sessionToken: string;
  targetUser: { id: string; email: string; name: string };
}

async function impersonate() {
  const admin = await signedIn({ role: "admin", twoFactorEnabled: true });
  const target = await register();
  const response = await admin.browser.post(`/api/admin/users/${target.id}/impersonate`, { reason: "  support  " });
  expect(response.status).toBe(200);
  const started = (await response.clone().json()) as Started;
  return { admin, target, response, started };
}

const stop = (browser: Browser, token: string) =>
  browser.post(`/api/admin/users/${token}/stop-impersonate`, { sessionToken: token });

function impersonationOf(token: string) {
  return deps.db
    .select()
    .from(tables.impersonationSession)
    .where(eq(tables.impersonationSession.sessionToken, token))
    .get();
}

describe("impersonation", () => {
  it("b:B19 swaps the browser session to the target user", async () => {
    const { admin, target, response, started } = await impersonate();
    expect(started.targetUser).toEqual({ id: target.id, email: target.email, name: "Test Person" });
    expect(await admin.browser.sessionUser()).toMatchObject({ id: target.id });
    expect((await admin.browser.request("/api/admin/api-keys")).status).toBe(403);
    const cookies = response.headers.getSetCookie();
    const ticket = cookies.find((cookie) => cookie.startsWith("vk_impersonator="));
    for (const part of ["HttpOnly", "SameSite=Lax", "Path=/", "Max-Age=3600"]) expect(ticket).toContain(part);
    expect(impersonationOf(started.sessionToken)).toMatchObject({ reason: "support", endedAt: null });
  });

  it("does not let Better Auth extend the one-hour session", async () => {
    const { admin, target, started } = await impersonate();
    await admin.browser.sessionUser();
    await admin.browser.request("/api/api-keys");
    const row = sessionsOf(target.id).find((entry) => entry.token === started.sessionToken);
    expect(row?.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 3_600_000);
  });

  it("restores the admin session on stop", async () => {
    const { admin, target, started } = await impersonate();
    const stopped = await stop(admin.browser, started.sessionToken);
    expect(await stopped.json()).toEqual({ success: true });
    expect(await admin.browser.sessionUser()).toMatchObject({ id: admin.id });
    expect(admin.browser.jar.has("vk_impersonator")).toBe(false);
    expect(sessionsOf(target.id)).toEqual([]);
    expect(impersonationOf(started.sessionToken)?.endedAt).toBeTruthy();
    const audited = deps.db
      .select()
      .from(tables.auditLog)
      .where(eq(tables.auditLog.userId, admin.id))
      .all()
      .map((entry) => entry.action);
    expect(audited).toContain("user.impersonate_stop");
    expect((await stop(admin.browser, started.sessionToken)).status).toBe(404);
  });

  it("refuses a stop from a session that is not impersonating", async () => {
    const { started } = await impersonate();
    const stranger = await signedIn();
    expect((await stop(stranger.browser, started.sessionToken)).status).toBe(404);
    expect(impersonationOf(started.sessionToken)?.endedAt).toBeNull();
  });

  it("restores the admin when the target session is gone or past its hour", async () => {
    for (const expire of [
      (token: string) => deps.db.delete(tables.session).where(eq(tables.session.token, token)).run(),
      (token: string) =>
        deps.db
          .update(tables.impersonationSession)
          .set({ createdAt: new Date(Date.now() - 3_601_000) })
          .where(eq(tables.impersonationSession.sessionToken, token))
          .run(),
    ]) {
      const { admin, started } = await impersonate();
      expire(started.sessionToken);
      expect(await admin.browser.sessionUser()).toMatchObject({ id: admin.id });
      expect(admin.browser.jar.has("vk_impersonator")).toBe(false);
      expect(impersonationOf(started.sessionToken)?.endedAt).toBeTruthy();
    }
  });

  it("does not restore from a forged return ticket", async () => {
    const { admin, started } = await impersonate();
    const forged = admin.browser.jar.get("vk_impersonator") ?? "";
    admin.browser.jar.set("vk_impersonator", `${forged.slice(0, -4)}0000`);
    deps.db.delete(tables.session).where(eq(tables.session.token, started.sessionToken)).run();
    expect(await admin.browser.sessionUser()).toBeNull();
  });

  it("refuses self, other admins and unknown users", async () => {
    const admin = await signedIn({ role: "admin", twoFactorEnabled: true });
    const other = await signedIn({ role: "admin" });
    const start = (id: string) => admin.browser.post(`/api/admin/users/${id}/impersonate`, { reason: "r" });
    expect((await start(admin.id)).status).toBe(400);
    expect((await start(other.id)).status).toBe(403);
    expect((await start("missing")).status).toBe(404);
  });
});
