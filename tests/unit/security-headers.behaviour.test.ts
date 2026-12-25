import { send } from "#root/tests/http/gateway-harness.ts";
import { beforeAll, describe, expect, it } from "bun:test";
import { resolveConfig } from "vite";

interface Csp {
  mode: string;
  directives: Record<string, string[]>;
}

let csp: Csp;

beforeAll(async () => {
  const config = await resolveConfig({ configFile: "vite.config.ts", logLevel: "silent" }, "build", "production");
  const setup = config.plugins.find((plugin) => plugin.name === "vite-plugin-sveltekit-setup");
  csp = (setup as unknown as { api: { options: { csp: Csp } } }).api.options.csp;
}, 60_000);

const directive = (name: string) => csp.directives[name];

describe("page security headers", () => {
  const header = async (name: string) => (await send("/pricing")).headers.get(name);

  it.each([
    ["x-frame-options", "DENY"],
    ["cross-origin-opener-policy", "same-origin"],
    ["cross-origin-resource-policy", "same-origin"],
    ["x-content-type-options", "nosniff"],
    ["referrer-policy", "strict-origin-when-cross-origin"],
    ["permissions-policy", "camera=(), microphone=(), geolocation=()"],
  ])("sets %s", async (name, value) => {
    expect(await header(name)).toBe(value);
  });

  it("sends no HSTS over plain HTTP", async () => {
    expect(await header("strict-transport-security")).toBeNull();
  });

  it("leaves API routes to the API header set", async () => {
    const response = await send("/api/health");

    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.has("permissions-policy")).toBe(false);
  });
});

describe("content security policy", () => {
  it("lets SvelteKit add the nonces and hashes", () => {
    expect(csp.mode).toBe("auto");
  });

  it("forbids framing", () => {
    expect(directive("frame-ancestors")).toEqual(["none"]);
  });

  it("allows scripts from itself and the API docs CDN and Google tag only, with no inline scripts", () => {
    expect(directive("script-src")).toEqual(["self", "https://cdn.jsdelivr.net", "https://www.googletagmanager.com"]);
  });

  it("allows inline styles, which Svelte transitions need", () => {
    expect(directive("style-src")).toContain("unsafe-inline");
  });

  it.each([
    ["object-src", ["none"]],
    ["base-uri", ["self"]],
    ["form-action", ["self"]],
    ["img-src", ["self", "data:", "blob:", "https:"]],
  ])("sets %s", (name, value) => {
    expect(directive(name)).toEqual(value);
  });

  it("allows connections to itself, Stripe and Firebase Analytics only", () => {
    expect(directive("connect-src")).toEqual([
      "self",
      "https://api.stripe.com",
      "https://*.stripe.com",
      "https://firebase.googleapis.com",
      "https://firebaseinstallations.googleapis.com",
      "https://www.googletagmanager.com",
      "https://*.google-analytics.com",
      "https://*.analytics.google.com",
      "https://analytics.google.com",
    ]);
  });
});
