import { Browser, PASSWORD, sessionsOf, signedIn } from "#root/tests/http/auth-client.ts";
import { deps, ORIGIN } from "#root/tests/http/gateway-harness.ts";
import { afterEach, beforeAll, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { session, user } from "#lib/server/db/tables/index.ts";
import {
  buttons,
  click,
  clientMounter,
  pageText,
  routeFetch,
  until,
  type ClientMount,
} from "#root/tests/helpers/client-mount.ts";

const FIREFOX = "Mozilla/5.0 (Windows NT 10.0; rv:130.0) Gecko/20100101 Firefox/130.0";
const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0 Safari/537.36";

let mountSettings: ClientMount;
let unmount: (() => void) | undefined;

beforeAll(async () => {
  mountSettings = await clientMounter("#src/routes/(app)/app/settings/+page.svelte", `${ORIGIN}/app/settings`);
}, 60_000);

afterEach(() => {
  unmount?.();
});

async function accountOnTwoDevices() {
  const account = await signedIn({ onboardingCompleted: true });
  const current = sessionsOf(account.id).map((row) => row.id);
  const other = new Browser();
  await other.request(
    "/api/auth/sign-in/email",
    "POST",
    { email: account.email, password: PASSWORD },
    {
      "user-agent": FIREFOX,
    },
  );
  const otherSession = sessionsOf(account.id).find((row) => !current.includes(row.id));
  if (!otherSession) throw new Error("The second sign-in made no session");
  return { ...account, other, otherSession };
}

async function openSettings(browser: Browser) {
  const agent = {
    request: (path: string, method: string, body?: string) =>
      browser.request(path, method, body, { "user-agent": CHROME }),
  };
  const calls = routeFetch(agent, ORIGIN);
  unmount = mountSettings();
  await until(() => pageText().includes("This device"), "the session list");
  return calls;
}

describe("session records", () => {
  it("keeps the address and user agent of each sign-in", async () => {
    const account = await accountOnTwoDevices();

    expect(account.otherSession).toMatchObject({ userAgent: FIREFOX, ipAddress: account.other.peer });
  });

  it("removes a user's sessions with the user", async () => {
    const account = await signedIn();

    deps.db.delete(user).where(eq(user.id, account.id)).run();

    expect(deps.db.select().from(session).where(eq(session.userId, account.id)).all()).toEqual([]);
  });
});

describe("sessions in settings", () => {
  it("shows an active sessions section", async () => {
    const account = await accountOnTwoDevices();

    await openSettings(account.browser);

    expect(pageText()).toContain("Active Sessions");
  });

  it("lists the sessions of the signed-in account", async () => {
    const account = await accountOnTwoDevices();

    const calls = await openSettings(account.browser);

    expect(calls.map(({ path, status }) => ({ path, status }))).toContainEqual({
      path: "/api/auth/list-sessions",
      status: 200,
    });
    expect(pageText()).toContain(account.other.peer);
  });

  it("signs one other session out", async () => {
    const account = await accountOnTwoDevices();
    await openSettings(account.browser);

    click("Log out");
    await until(() => sessionsOf(account.id).length === 1, "the session to go");

    expect(sessionsOf(account.id)[0]?.id).not.toBe(account.otherSession.id);
    expect(await account.other.sessionUser()).toBeNull();
  });

  it("signs every other session out", async () => {
    const account = await accountOnTwoDevices();
    await openSettings(account.browser);

    click("Sign out all others");
    await until(() => sessionsOf(account.id).length === 1, "the other sessions to go");

    expect(await account.browser.sessionUser()).not.toBeNull();
    expect(await account.other.sessionUser()).toBeNull();
  });

  it("marks the current session", async () => {
    const account = await accountOnTwoDevices();

    await openSettings(account.browser);

    expect(pageText().match(/This device/g)).toHaveLength(1);
  });

  it("offers to sign out all others only when there are others", async () => {
    const account = await signedIn({ onboardingCompleted: true });

    await openSettings(account.browser);

    expect(buttons("Sign out all others")).toHaveLength(0);
  });

  it("offers a sign out button on every session but the current one", async () => {
    const account = await accountOnTwoDevices();

    await openSettings(account.browser);

    expect(buttons("Log out")).toHaveLength(1);
  });

  it("names the browser and operating system of a session", async () => {
    const account = await accountOnTwoDevices();

    await openSettings(account.browser);

    expect(pageText()).toContain("Firefox on Windows");
  });
});
