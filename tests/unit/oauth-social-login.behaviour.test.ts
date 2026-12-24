import { afterEach, beforeAll, describe, expect, it, spyOn } from "bun:test";
import { eq } from "drizzle-orm";

import { account as accountTable } from "#lib/server/db/tables/index.ts";
import { readEnv } from "#lib/server/env.server.ts";
import {
  buttons,
  click,
  clientMounter,
  pageText,
  routeFetch,
  until,
  type ClientMount,
} from "#root/tests/helpers/client-mount.ts";
import { loadProviders } from "#src/routes/(auth)/providers.server.ts";

Object.assign(process.env, {
  GOOGLE_CLIENT_ID: "test-google-id",
  GOOGLE_CLIENT_SECRET: "test-google-secret",
  GITHUB_CLIENT_ID: "test-github-id",
  GITHUB_CLIENT_SECRET: "test-github-secret",
});

const { deps, ORIGIN } = await import("#root/tests/http/gateway-harness.ts");
const { Browser, signedIn } = await import("#root/tests/http/auth-client.ts");

const OAUTH_NAMES = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"];

let mountLogin: ClientMount;
let mountRegister: ClientMount;
let mountSettings: ClientMount;
let mountError: ClientMount;
let unmount: (() => void) | undefined;

beforeAll(async () => {
  mountLogin = await clientMounter("#src/routes/(auth)/login/+page.svelte", `${ORIGIN}/login?next=/app/items`);
  mountRegister = await clientMounter("#src/routes/(auth)/register/+page.svelte", `${ORIGIN}/register`);
  mountSettings = await clientMounter("#src/routes/(app)/app/settings/+page.svelte", `${ORIGIN}/app/settings`);
  mountError = await clientMounter(
    "#src/routes/(auth)/auth-error/+page.svelte",
    `${ORIGIN}/auth-error?error=session_expired`,
  );
}, 60_000);

afterEach(() => {
  unmount?.();
  unmount = undefined;
});

const PROVIDERS = { data: { providers: ["google", "github"] } };

function open(mount: ClientMount) {
  const calls = routeFetch(new Browser(), ORIGIN);
  unmount = mount(PROVIDERS);
  return calls;
}

const socialRequest = (calls: ReturnType<typeof open>) =>
  calls.find((call) => call.path === "/api/auth/sign-in/social");

async function startSocial(calls: ReturnType<typeof open>, button: string) {
  click(button);
  await until(() => socialRequest(calls), "the social sign-in request");
  return JSON.parse(socialRequest(calls)?.body ?? "{}") as { provider: string; callbackURL: string };
}

async function openSettings(linked: string[] = []) {
  const person = await signedIn({ onboardingCompleted: true });
  for (const providerId of linked) {
    deps.db
      .insert(accountTable)
      .values({ id: Bun.randomUUIDv7(), accountId: providerId, providerId, issuer: providerId, userId: person.id })
      .run();
  }
  const calls = routeFetch(person.browser, ORIGIN);
  unmount = mountSettings();
  await until(() => calls.some((call) => call.path === "/api/auth/list-accounts"), "the account list");
  await until(() => pageText().includes("Connected Accounts"), "the accounts section");
  return { ...person, calls };
}

const accountsOf = (userId: string) => deps.db.select().from(accountTable).where(eq(accountTable.userId, userId)).all();

describe("oauth env configuration", () => {
  const run = Bun.spawnSync(
    [process.execPath, "--env-file=.env.example", "-e", "console.log(JSON.stringify(process.env))"],
    {
      cwd: Bun.fileURLToPath(import.meta.resolve("#root/package.json")).replace(/package\.json$/, ""),
      env: {},
    },
  );
  const example = JSON.parse(run.stdout.toString()) as Record<string, string>;

  it("lists the OAuth variables in .env.example", () => {
    for (const name of OAUTH_NAMES) expect(Object.keys(example)).toContain(name);
  });

  it("leaves them empty, which keeps the providers off", () => {
    const { providerEnv } = readEnv(example);

    expect(loadProviders({ locals: { deps: { env: { providerEnv } } } } as never)).toEqual({ providers: [] });
  });
});

describe("social login buttons", () => {
  it("starts the provider's authorization with the callback URL", async () => {
    const response = await new Browser().post("/api/auth/sign-in/social", { provider: "google", callbackURL: "/app" });

    const { url } = (await response.json()) as { url: string };
    expect(new URL(url).hostname).toBe("accounts.google.com");
    expect(new URL(url).searchParams.get("redirect_uri")).toBe(`${ORIGIN}/api/auth/callback/google`);
  });

  it("offers Google and GitHub", () => {
    open(mountLogin);

    expect(buttons("Continue with Google")).toHaveLength(1);
    expect(buttons("Continue with GitHub")).toHaveLength(1);
  });

  it("shows why a provider could not start", async () => {
    const calls = routeFetch(
      { request: () => Promise.resolve(Response.json({ message: "Provider is down" }, { status: 500 })) },
      ORIGIN,
    );
    unmount = mountLogin(PROVIDERS);

    click("Continue with Google");

    await until(() => pageText().includes("Provider is down"), "the error");
    expect(socialRequest(calls)?.status).toBe(500);
  });

  it("shows the spinner on the chosen provider only", async () => {
    routeFetch({ request: () => new Promise<Response>(() => {}) }, ORIGIN);
    unmount = mountRegister(PROVIDERS);

    click("Continue with GitHub");

    const chosen = () => [...document.querySelectorAll("[data-provider][data-chosen]")];
    await until(() => chosen().length > 0, "the chosen provider");
    expect(chosen().map((element) => element.getAttribute("data-provider"))).toEqual(["github"]);
  });
});

describe("login page with social buttons", () => {
  it("shows the social buttons", () => {
    open(mountLogin);

    expect(document.querySelectorAll("[data-provider]")).toHaveLength(2);
  });

  it("returns to the requested page after a social sign-in", async () => {
    const calls = open(mountLogin);

    expect(await startSocial(calls, "Continue with Google")).toMatchObject({
      provider: "google",
      callbackURL: "/app/items",
    });
  });
});

describe("register page with social buttons", () => {
  it("shows the social buttons and sends new people to the app", async () => {
    const calls = open(mountRegister);

    expect(await startSocial(calls, "Continue with GitHub")).toMatchObject({ provider: "github", callbackURL: "/app" });
  });
});

describe("settings connected accounts", () => {
  it("has a connected accounts section", async () => {
    await openSettings();

    expect(pageText()).toContain("Connected Accounts");
  });

  it("links a social account", async () => {
    const person = await openSettings();

    click("Connect");

    await until(() => person.calls.some((call) => call.path === "/api/auth/link-social"), "the link request");
    expect(person.calls.find((call) => call.path === "/api/auth/link-social")).toMatchObject({ status: 200 });
  });

  it("unlinks a social account", async () => {
    const person = await openSettings(["google"]);
    await until(() => buttons("Remove").length === 1, "the unlink button");

    click("Remove");

    await until(() => accountsOf(person.id).length === 1, "the account to go");
    expect(accountsOf(person.id)[0]?.providerId).toBe("credential");
  });

  it("lists the linked accounts", async () => {
    await openSettings(["github"]);

    await until(() => pageText().includes("Connected"), "the linked state");
    expect(pageText().match(/Not connected/g)).toHaveLength(1);
  });

  it("shows the provider names", async () => {
    await openSettings();

    expect(pageText()).toContain("Google");
    expect(pageText()).toContain("GitHub");
  });
});

describe("oauth error page", () => {
  it("explains the failure", () => {
    unmount = mountError({});

    expect(pageText()).toContain("Authentication Error");
    expect(pageText()).toContain("Sign-in failed");
  });

  it("links back to the login page", () => {
    unmount = mountError({});

    expect(document.querySelector("a[href='/login']")?.textContent?.trim()).toBe("Back to login");
  });

  it("reads the error from the URL", () => {
    const lookup = spyOn(URLSearchParams.prototype, "get");
    unmount = mountError({});

    expect(lookup).toHaveBeenCalledWith("error");
    expect(pageText()).not.toContain("An authentication error occurred");
    lookup.mockRestore();
  });
});
