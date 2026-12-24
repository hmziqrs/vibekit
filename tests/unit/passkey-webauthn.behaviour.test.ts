import { Browser, signedIn } from "#root/tests/http/auth-client.ts";
import { deps, ORIGIN } from "#root/tests/http/gateway-harness.ts";
import { afterEach, beforeAll, describe, expect, it } from "bun:test";
import { eq, getTableColumns, sql } from "drizzle-orm";

import { passkey, user } from "#lib/server/db/tables/index.ts";
import {
  buttons,
  click,
  clientMounter,
  pageText,
  routeFetch,
  until,
  type ClientMount,
} from "#root/tests/helpers/client-mount.ts";

let mountSettings: ClientMount;
let mountLogin: ClientMount;
let unmount: (() => void) | undefined;

beforeAll(async () => {
  mountSettings = await clientMounter("#src/routes/(app)/app/settings/+page.svelte", `${ORIGIN}/app/settings`);
  mountLogin = await clientMounter("#src/routes/(auth)/login/+page.svelte", `${ORIGIN}/login`);
}, 60_000);

afterEach(() => {
  unmount?.();
  unmount = undefined;
});

const rowsOf = <T>(query: string) => deps.db.all<T>(sql.raw(query));
const indexNames = () =>
  rowsOf<{ name: string }>("SELECT name FROM pragma_index_list('passkey')").map((row) => row.name);

function addPasskey(userId: string, name: string): string {
  const id = Bun.randomUUIDv7();
  deps.db
    .insert(passkey)
    .values({
      id,
      userId,
      name,
      publicKey: "key",
      credentialID: id,
      counter: 0,
      deviceType: "singleDevice",
      backedUp: false,
    })
    .run();
  return id;
}

const passkeysOf = (userId: string) => deps.db.select().from(passkey).where(eq(passkey.userId, userId)).all();

async function openSettings(stored: string[] = []) {
  const account = await signedIn({ onboardingCompleted: true });
  for (const name of stored) addPasskey(account.id, name);
  const calls = routeFetch(account.browser, ORIGIN);
  unmount = mountSettings();
  await until(() => calls.some((call) => call.path === "/api/auth/passkey/list-user-passkeys"), "the passkey list");
  await until(() => stored.every((name) => pageText().includes(name)), "the passkey names");
  return { ...account, calls };
}

function openLogin() {
  const calls = routeFetch(new Browser(), ORIGIN);
  unmount = mountLogin({ data: { providers: [] } });
  return calls;
}

describe("passkey configuration", () => {
  it("offers registration for the application's own relying party", async () => {
    const account = await signedIn();

    const response = await account.browser.request("/api/auth/passkey/generate-register-options");

    expect(await response.json()).toMatchObject({ rp: { name: "Vibekit" } });
  });

  it("uses the host of the origin as the relying party id", async () => {
    const response = await new Browser().request("/api/auth/passkey/generate-authenticate-options");

    expect(await response.json()).toMatchObject({ rpId: new URL(ORIGIN).hostname });
  });

  it("has the columns WebAuthn needs", () => {
    for (const column of ["credentialID", "publicKey", "counter", "deviceType", "backedUp", "transports"]) {
      expect(Object.keys(getTableColumns(passkey))).toContain(column);
    }
  });

  it("removes passkeys with their user", async () => {
    const account = await signedIn();
    addPasskey(account.id, "Laptop");

    deps.db.delete(user).where(eq(user.id, account.id)).run();

    expect(passkeysOf(account.id)).toEqual([]);
  });

  it("indexes credential and user lookups", () => {
    for (const name of ["passkey_credentialID_idx", "passkey_userId_idx"]) expect(indexNames()).toContain(name);
  });

  it("lists a user's passkeys through the user relation", async () => {
    const account = await signedIn();
    addPasskey(account.id, "Phone");

    const response = await account.browser.request("/api/auth/passkey/list-user-passkeys");

    expect(await response.json()).toMatchObject([{ name: "Phone", userId: account.id }]);
  });

  it("builds the passkey table from the migrations", () => {
    const columns = rowsOf<{ name: string }>("SELECT name FROM pragma_table_info('passkey')").map((row) => row.name);
    const targets = rowsOf<{ table: string }>("SELECT \"table\" FROM pragma_foreign_key_list('passkey')");

    for (const name of ["credential_id", "public_key", "user_id"]) expect(columns).toContain(name);
    expect(targets).toEqual([{ table: "user" }]);
  });

  it("builds the passkey indexes from the migrations", () => {
    expect(indexNames()).toContain("passkey_userId_idx");
  });
});

describe("passkey login page", () => {
  it("has a passkey sign-in button", () => {
    openLogin();

    expect(buttons("Sign in with Passkey")).toHaveLength(1);
  });

  it("asks the server for a passkey challenge on click", async () => {
    const calls = openLogin();

    click("Sign in with Passkey");

    await until(
      () => calls.some((call) => call.path === "/api/auth/passkey/generate-authenticate-options"),
      "the challenge",
    );
  });

  it("shows an error when the passkey sign-in fails", async () => {
    openLogin();

    click("Sign in with Passkey");

    await until(() => document.querySelector("[data-slot='notice'], [role='alert']"), "the error notice");
    expect(window.location.pathname).not.toBe("/app");
  });

  it("separates the email form from the passkey button", () => {
    openLogin();

    const text = pageText();
    expect(text.indexOf("or", text.indexOf("Forgot your password?"))).toBeLessThan(
      text.indexOf("Sign in with Passkey"),
    );
  });

  it("styles the passkey button as a secondary, full-width action", () => {
    openLogin();

    const [button] = buttons("Sign in with Passkey");
    expect(button?.dataset["variant"] ?? button?.className).toContain("outline");
    expect(button?.parentElement?.className).toContain("flex-col");
  });
});

describe("passkey settings", () => {
  it("has a passkey section", async () => {
    await openSettings();

    expect(pageText()).toContain("Passkeys");
  });

  it("starts registration from the add button", async () => {
    const account = await openSettings();

    click("Add Passkey");

    await until(
      () => account.calls.some((call) => call.path === "/api/auth/passkey/generate-register-options"),
      "the registration challenge",
    );
  });

  it("lists the registered passkeys", async () => {
    await openSettings(["Work laptop", "Phone"]);

    expect(pageText()).toContain("Work laptop");
    expect(pageText()).toContain("Phone");
  });

  it("removes a passkey after confirmation", async () => {
    const account = await openSettings(["Old key"]);

    click("Remove");
    await until(() => document.querySelector("[role='alertdialog'], [role='dialog']"), "the confirmation");
    const dialog = document.querySelector("[role='alertdialog'], [role='dialog']");
    [...(dialog?.querySelectorAll("button") ?? [])].find((button) => button.textContent?.trim() === "Remove")?.click();

    await until(() => passkeysOf(account.id).length === 0, "the passkey to go");
  });

  it("keeps the passkey when the removal is cancelled", async () => {
    const account = await openSettings(["Keep me"]);

    click("Remove");
    await until(() => document.querySelector("[role='alertdialog'], [role='dialog']"), "the confirmation");
    click("Cancel");
    await Bun.sleep(100);

    expect(account.calls.some((call) => call.path === "/api/auth/passkey/delete-passkey")).toBe(false);
    expect(passkeysOf(account.id)).toHaveLength(1);
  });
});
