import { deps } from "#root/tests/http/gateway-harness.ts";
import {
  alertsTo,
  Browser,
  enrol,
  eventsOf,
  mailsTo,
  PASSWORD,
  register,
  sessionsOf,
  signedIn,
  totp,
  uniqueEmail,
  userByEmail,
} from "#root/tests/http/auth-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import * as tables from "#lib/server/db/tables/index.ts";

describe("sign-up and sign-in through the gateway", () => {
  it("creates an account, demands verification, then signs in", async () => {
    const browser = new Browser();
    const email = uniqueEmail();
    const signUp = await browser.post("/api/auth/sign-up/email", { name: "New", email, password: PASSWORD });
    expect(signUp.status).toBe(200);
    expect(userByEmail(email).emailVerified).toBe(false);
    expect((await browser.signIn(email)).status).toBe(403);
    expect(mailsTo(email).length).toBeGreaterThan(0);

    const account = await register();
    const response = await account.browser.signIn(account.email);
    expect(response.status).toBe(200);
    expect(await account.browser.sessionUser()).toMatchObject({ id: account.id, emailVerified: true });
    expect(eventsOf(account.id, "login").map((event) => event.ipAddress)).toEqual([account.browser.peer]);
    expect(sessionsOf(account.id).map((entry) => entry.ipAddress)).toEqual([account.browser.peer]);
  });

  it("keeps five sessions and never drops the new one", async () => {
    const { email, id } = await register();
    let last = new Browser();
    for (let attempt = 0; attempt < 7; attempt++) {
      last = new Browser("198.51.100.200");
      expect((await last.signIn(email)).status).toBe(200);
    }
    expect(sessionsOf(id)).toHaveLength(5);
    expect(await last.sessionUser()).toMatchObject({ id });
  });

  it("alerts only for a sign-in from an address the other sessions do not know", async () => {
    const { email, id } = await register();
    await new Browser("192.0.2.1").signIn(email);
    expect(eventsOf(id, "new_device")).toHaveLength(0);
    await new Browser("192.0.2.1").signIn(email);
    expect(eventsOf(id, "new_device")).toHaveLength(0);
    await new Browser("192.0.2.2").signIn(email);
    expect(eventsOf(id, "new_device").map((event) => event.metadata)).toEqual(['{"knownIPCount":2}']);
    expect(alertsTo(email, "new device")).toBe(1);
  });

  it("revokes the other sessions on a password change and alerts the account", async () => {
    const { browser, email, id } = await signedIn();
    const other = new Browser();
    await other.signIn(email);
    const changed = await browser.post("/api/auth/change-password", {
      currentPassword: PASSWORD,
      newPassword: "another-long-passphrase",
      revokeOtherSessions: false,
    });
    expect(changed.status).toBe(200);
    expect(await other.sessionUser()).toBeNull();
    expect(await browser.sessionUser()).toMatchObject({ id });
    expect(eventsOf(id, "password_change")).toHaveLength(1);
    expect(alertsTo(email, "password change")).toBe(1);
  });

  it("signs out and records it", async () => {
    const { browser, id } = await signedIn();
    expect((await browser.post("/api/auth/sign-out")).status).toBe(200);
    expect(await browser.sessionUser()).toBeNull();
    expect(eventsOf(id, "logout")).toHaveLength(1);
  });
});

describe("two-factor through the gateway", () => {
  it("challenges an enrolled account and records the login only after the code", async () => {
    const { browser, email, id } = await signedIn();
    const { totpURI, backupCodes } = await enrol(browser);
    expect(userByEmail(email).twoFactorEnabled).toBe(true);
    expect(alertsTo(email, "two factor change")).toBe(1);
    const logins = eventsOf(id, "login").length;

    const second = new Browser();
    const challenged = await second.signIn(email);
    expect(await challenged.json()).toMatchObject({ twoFactorRedirect: true });
    expect(await second.sessionUser()).toBeNull();
    expect(eventsOf(id, "login")).toHaveLength(logins);

    expect((await second.post("/api/auth/two-factor/verify-totp", { code: "000000" })).status).toBe(401);
    expect((await second.post("/api/auth/two-factor/verify-totp", { code: totp(totpURI) })).status).toBe(200);
    expect(await second.sessionUser()).toMatchObject({ id });
    expect(eventsOf(id, "login")).toHaveLength(logins + 1);

    const third = new Browser();
    await third.signIn(email);
    const code = backupCodes[0];
    expect((await third.post("/api/auth/two-factor/verify-backup-code", { code })).status).toBe(200);
    expect(await third.sessionUser()).toMatchObject({ id });
  });

  it("skips the challenge on a trusted device until the device is revoked", async () => {
    const { browser, email, id } = await signedIn();
    const { totpURI } = await enrol(browser);
    const device = new Browser();
    await device.signIn(email);
    await device.post("/api/auth/two-factor/verify-totp", { code: totp(totpURI), trustDevice: true });
    await device.post("/api/auth/sign-out");
    expect(await (await device.signIn(email)).json()).toMatchObject({ user: { id } });

    const listed = await device.request("/api/trusted-devices");
    const { devices } = (await listed.json()) as { devices: { id: string }[] };
    expect(devices).toHaveLength(1);
    expect((await device.request(`/api/trusted-devices/${devices[0]?.id}`, "DELETE")).status).toBe(200);
    await device.post("/api/auth/sign-out");
    expect(await (await device.signIn(email)).json()).toMatchObject({ twoFactorRedirect: true });
  });

  it("lets an enrolled admin reach admin routes and alerts on disable", async () => {
    const { browser, email, id } = await signedIn({ role: "admin" });
    expect((await browser.request("/api/admin/api-keys")).status).toBe(403);
    await enrol(browser);
    expect((await browser.request("/api/admin/api-keys")).status).toBe(200);
    expect((await browser.post("/api/auth/two-factor/disable", { password: PASSWORD })).status).toBe(200);
    expect(eventsOf(id, "two_factor_disabled")).toHaveLength(1);
    expect(alertsTo(email, "two factor change")).toBe(2);
    expect(deps.db.select().from(tables.twoFactor).where(eq(tables.twoFactor.userId, id)).all()).toEqual([]);
  });
});
