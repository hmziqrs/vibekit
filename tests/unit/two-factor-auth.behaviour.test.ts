import { Browser, enrol, PASSWORD, register, signedIn, totp, userByEmail } from "#root/tests/http/auth-client.ts";
import { deps, ORIGIN } from "#root/tests/http/gateway-harness.ts";
import { afterEach, beforeAll, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { twoFactor, user } from "#lib/server/db/tables/index.ts";
import {
  click,
  clientMounter,
  fill,
  pageText,
  routeFetch,
  submit,
  until,
  type ClientMount,
} from "#root/tests/helpers/client-mount.ts";

let mountSettings: ClientMount;
let mountChallenge: ClientMount;
let mountLogin: ClientMount;
let unmount: (() => void) | undefined;

beforeAll(async () => {
  mountSettings = await clientMounter("#src/routes/(app)/app/settings/+page.svelte", `${ORIGIN}/app/settings`);
  mountChallenge = await clientMounter("#src/routes/(auth)/two-factor/+page.svelte", `${ORIGIN}/two-factor`);
  mountLogin = await clientMounter("#src/routes/(auth)/login/+page.svelte", `${ORIGIN}/login`);
}, 60_000);

beforeAll(() => {
  const canvas = HTMLCanvasElement.prototype as unknown as { getContext: () => object; toDataURL: () => string };
  canvas.getContext = () => ({
    createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    clearRect: () => {},
    putImageData: () => {},
  });
  canvas.toDataURL = () => "data:image/png;base64,";
});

function close(): void {
  unmount?.();
  unmount = undefined;
}

afterEach(close);

const factorsOf = (userId: string) => deps.db.select().from(twoFactor).where(eq(twoFactor.userId, userId)).all();

async function enrolled() {
  const account = await signedIn({ onboardingCompleted: true });
  const secrets = await enrol(account.browser);
  return { ...account, ...secrets };
}

async function challenged() {
  const account = await enrolled();
  const browser = new Browser();
  const response = await browser.signIn(account.email);
  expect(await response.json()).toMatchObject({ twoFactorRedirect: true });
  return { ...account, browser };
}

async function openChallenge() {
  const account = await challenged();
  const calls = routeFetch(account.browser, ORIGIN);
  unmount = mountChallenge({});
  return { ...account, calls };
}

describe("two-factor configuration", () => {
  it("issues TOTP secrets under the Vibekit name", async () => {
    const account = await enrolled();

    expect(new URL(account.totpURI).searchParams.get("issuer")).toBe("Vibekit");
  });

  it("sends a challenged sign-in to the two-factor page", async () => {
    const account = await enrolled();
    const browser = new Browser();
    const calls = routeFetch(browser, ORIGIN);
    unmount = mountLogin({ data: { providers: [] } });

    fill("input[name=email]", account.email);
    fill("input[name=password]", PASSWORD);
    submit();

    await until(() => String(window.location.href).endsWith("/two-factor"), "the two-factor page");
    expect(calls.map(({ path, status }) => ({ path, status }))).toContainEqual({
      path: "/api/auth/sign-in/email",
      status: 200,
    });
  });

  it("stores one encrypted secret per enrolled account", async () => {
    const account = await enrolled();

    const rows = factorsOf(account.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.secret).not.toContain(new URL(account.totpURI).searchParams.get("secret") ?? "missing");
    deps.db.delete(user).where(eq(user.id, account.id)).run();
    expect(factorsOf(account.id)).toEqual([]);
  });

  it("marks the user as enrolled only after a code is verified", async () => {
    const account = await register();
    await account.browser.signIn(account.email);

    await account.browser.post("/api/auth/two-factor/enable", { password: PASSWORD });

    expect(userByEmail(account.email).twoFactorEnabled).not.toBe(true);
    const done = await enrolled();
    expect(userByEmail(done.email).twoFactorEnabled).toBe(true);
  });

  it("builds the factor table from the migrations", async () => {
    const account = await enrolled();

    expect(factorsOf(account.id)[0]).toMatchObject({ userId: account.id });
  });
});

describe("two-factor verification page", () => {
  it("verifies a code or a backup code and can trust the device", async () => {
    const first = await openChallenge();
    document.querySelector<HTMLElement>("#trust-device")?.click();
    fill("#code", totp(first.totpURI));
    submit();
    await until(() => first.calls.some((call) => call.path === "/api/auth/two-factor/verify-totp"), "the TOTP check");

    expect(first.calls.find((call) => call.path.endsWith("verify-totp"))).toMatchObject({ status: 200 });
    expect(JSON.parse(first.calls.find((call) => call.path.endsWith("verify-totp"))?.body ?? "{}")).toMatchObject({
      trustDevice: true,
    });
    expect(pageText()).toContain("Trust this device");
    close();

    const second = await openChallenge();
    click("Use a backup code instead");
    await until(() => document.querySelector("#code[placeholder='XXXX-XXXX']"), "the backup code field");
    fill("#code", second.backupCodes[0] ?? "");
    submit();
    await until(() => second.calls.some((call) => call.path.endsWith("verify-backup-code")), "the backup check");

    expect(second.calls.find((call) => call.path.endsWith("verify-backup-code"))).toMatchObject({ status: 200 });
  });
});

describe("two-factor in settings", () => {
  it("enables, verifies, regenerates codes and disables", async () => {
    const account = await signedIn({ onboardingCompleted: true });
    const calls = routeFetch(account.browser, ORIGIN);
    unmount = mountSettings();
    const answered = (path: string) => () => calls.find((call) => call.path === `/api/auth/two-factor/${path}`);
    const password = "input[type=password][aria-label='Your password']";

    expect(pageText()).toContain("Two-Factor Authentication");
    await until(() => pageText().includes("Enable 2FA"), "the two-factor status");
    click("Enable 2FA");
    await until(() => document.querySelector(password), "the password field");
    fill(password, PASSWORD);
    click("Continue");
    await until(() => pageText().includes("Step 3: Verify setup"), "the setup steps");

    const uri = /otpauth:\/\/\S+?(?=\s)/.exec(pageText())?.[0] ?? "";
    fill("input[aria-label='Verification code']", totp(uri));
    submit("form:has(input[aria-label='Verification code'])");
    await until(() => pageText().includes("Two-factor authentication is enabled"), "enrolment");
    expect(answered("enable")()).toMatchObject({ status: 200 });
    expect(answered("verify-totp")()).toMatchObject({ status: 200 });

    click("Regenerate backup codes");
    await until(() => document.querySelector(password), "the password field");
    fill(password, PASSWORD);
    click("Confirm");
    await until(() => pageText().includes("New backup codes"), "new codes");
    expect(answered("generate-backup-codes")()).toMatchObject({ status: 200 });

    click("Disable 2FA");
    await until(() => document.querySelector(password), "the password field");
    fill(password, PASSWORD);
    click("Confirm Disable");
    await until(answered("disable"), "the disable call");
    expect(answered("disable")()).toMatchObject({ status: 200 });
    expect(userByEmail(account.email).twoFactorEnabled).toBe(false);
  });

  it("offers no switch when the status fails to load", async () => {
    const { browser } = await signedIn({ onboardingCompleted: true });
    const failing = {
      request: (path: string, method: string, body?: string) =>
        path.startsWith("/api/auth/get-session")
          ? Promise.resolve(Response.json({ message: "down" }, { status: 503 }))
          : browser.request(path, method, body),
    };
    routeFetch(failing, ORIGIN);
    unmount = mountSettings();

    await until(() => pageText().includes("Failed to load two-factor status"), "the failure");
    expect(pageText()).not.toContain("Enable 2FA");
  });
});
