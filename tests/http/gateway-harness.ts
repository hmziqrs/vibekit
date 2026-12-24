import "#root/tests/preload.server.ts";
import { mock } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Deps } from "#lib/server/deps.server.ts";
import type { ApiApp } from "#lib/server/http/define-route.server.ts";
import type { ApiRouteModule, SvelteKitModule } from "#lib/server/http/route-modules.server.ts";

export const ORIGIN = "http://localhost:3000";
const SECRET = "vibekit-test-secret-0123456789abcdef";

const root = Bun.fileURLToPath(import.meta.resolve("#root/package.json")).replace(/package\.json$/, "");
const directory = mkdtempSync(join(tmpdir(), "vibekit-http-"));
Object.assign(process.env, {
  BETTER_AUTH_SECRET: SECRET,
  DATABASE_PATH: join(directory, "test.db"),
  ORIGIN,
  UPLOAD_DIR: join(directory, "uploads"),
  VISITOR_HASH_KEY: "vibekit-test-visitor-hash-key-0123456789",
});

export async function loadModules<T>(pattern: string): Promise<Record<string, T>> {
  const modules: Record<string, T> = {};
  for await (const file of new Bun.Glob(pattern).scan({ cwd: root })) {
    modules[`/${file}`] = (await import(join(root, file))) as T;
  }
  return modules;
}

interface Hop {
  event: unknown;
  resolve: (event: unknown, options?: unknown) => Promise<Response> | Response;
}
type Step = (hop: Hop) => Promise<Response> | Response;

export const hookNames: string[] = [];

function sequence(...handlers: Step[]): Step {
  hookNames.push(...handlers.map((handler) => handler.name));
  return ({ event, resolve }) => {
    const step = async (index: number, current: unknown): Promise<Response> => {
      const handler = handlers[index];
      if (!handler) return resolve(current);
      return handler({ event: current, resolve: (next) => step(index + 1, next) });
    };
    return step(0, event);
  };
}

await mock.module("@sveltejs/kit/hooks", () => ({ sequence }));

const cookies = { set: () => {}, get: () => {}, getAll: () => [], delete: () => {}, serialize: () => "" };
await mock.module("$app/server", () => ({ getRequestEvent: () => ({ cookies, locals: {} }) }));

const { migrateDatabase } = await import("#lib/server/db/migrate.server.ts");
migrateDatabase(join(directory, "test.db"), join(root, "drizzle"));

const { defineRoute } = await import("#lib/server/http/define-route.server.ts");
const { rateLimitRule, routeSecurity } = await import("#lib/server/http/route-meta.server.ts");

export const fixtureRoutes: ApiRouteModule = {
  mount: (app: ApiApp, _deps: Deps) => {
    const echo = (name: string, path: string, security: Parameters<typeof routeSecurity>[1]) =>
      defineRoute(app, { method: "POST", path, name, security: routeSecurity("POST", security) }, ({ body }) => ({
        received: JSON.stringify(body ?? null).length,
      }));
    echo("test.public", "/api/_test/public", { access: "public" });
    echo("test.session", "/api/_test/session", { access: "session" });
    echo("test.key", "/api/_test/key", { access: "session-or-key" });
    echo("test.admin", "/api/_test/admin", { access: "admin" });
    echo("test.limited", "/api/_test/limited", { access: "public", rateLimit: rateLimitRule("test-limited", 3) });
    echo("test.other", "/api/_test/other", { access: "public", rateLimit: rateLimitRule("test-other", 3) });
    echo("test.burst", "/api/_test/burst", { access: "public", rateLimit: rateLimitRule("test-burst", 10) });
    for (const method of ["GET", "POST"] as const) {
      defineRoute(
        app,
        {
          method,
          path: "/api/_test/slow",
          name: `test.slow.${method}`,
          security: routeSecurity(method, { access: "public" }),
        },
        async () => {
          await Bun.sleep(12_000);
          return { done: true };
        },
      );
    }
    defineRoute(
      app,
      {
        method: "GET",
        path: "/api/_test/broken",
        name: "test.broken",
        security: routeSecurity("GET", { access: "public" }),
      },
      () => {
        throw new Error("SQLITE_CONSTRAINT: secret table detail");
      },
    );
    return app;
  },
};

const apiModules = await loadModules<ApiRouteModule>("src/lib/domains/*/*routes.server.ts");
const svelteKitModules = {
  ...(await loadModules<SvelteKitModule>("src/routes/api/**/+server.ts")),
  ...(await loadModules<SvelteKitModule>("src/routes/billing/webhooks/stripe/+server.ts")),
};

await mock.module("#lib/server/http/route-modules.server.ts", () => ({
  bundledApiModules: () => ({ ...apiModules, "/tests/fixtures": fixtureRoutes }),
  bundledSvelteKitModules: () => svelteKitModules,
  bundledJobModules: () => ({}),
}));

const { handle } = await import("#src/hooks.server.ts");
const { createDeps } = await import("#lib/server/deps.server.ts");
const tables = await import("#lib/server/db/tables/index.ts");

export const deps = createDeps();

export interface SendOptions {
  peer?: string;
  routeId?: string;
  resolve?: (event: never) => Promise<Response> | Response;
}

export async function handleRequest(request: Request, options: SendOptions = {}): Promise<Response> {
  const event = {
    request,
    url: new URL(request.url),
    route: { id: options.routeId ?? null },
    locals: {},
    cookies,
    getClientAddress: () => options.peer ?? "203.0.113.10",
  };
  const run = handle as unknown as Step;
  const notFound = () => new Response("Not Found", { status: 404 });
  return run({ event, resolve: (options.resolve ?? notFound) as Hop["resolve"] });
}

export function send(path: string, init: RequestInit = {}, options: SendOptions = {}): Promise<Response> {
  return handleRequest(new Request(`${ORIGIN}${path}`, init), options);
}

export function postJson(path: string, body: unknown, headers: Record<string, string> = {}, options: SendOptions = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return send(
    path,
    {
      method: "POST",
      body: text,
      headers: { "content-type": "application/json", "content-length": String(Buffer.byteLength(text)), ...headers },
    },
    options,
  );
}

export async function errorOf(response: Response) {
  const { error } = (await response.json()) as { error: { code: string; message: string; details?: unknown } };
  return error;
}

export interface UserFixture {
  role?: "user" | "admin";
  status?: "active" | "suspended" | "deactivated";
  twoFactorEnabled?: boolean;
}

export function createUser(fixture: UserFixture = {}): string {
  const id = Bun.randomUUIDv7();
  deps.db
    .insert(tables.user)
    .values({ id, name: "Test User", email: `${id}@example.com`, emailVerified: true, ...fixture })
    .run();
  return id;
}

export function sessionCookie(userId: string): string {
  const token = Bun.randomUUIDv7();
  deps.db
    .insert(tables.session)
    .values({
      id: Bun.randomUUIDv7(),
      token,
      userId,
      expiresAt: new Date(Date.now() + 3_600_000),
      updatedAt: new Date(),
    })
    .run();
  const signature = new Bun.CryptoHasher("sha256", SECRET).update(token).digest("base64");
  return `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`;
}

export function createKey(userId: string, scopes: string[], rateLimit: number | null = null) {
  const id = Bun.randomUUIDv7();
  const token = `vk_live_${id.replaceAll("-", "")}`;
  const keyHash = new Bun.CryptoHasher("sha256").update(token).digest("hex");
  deps.db
    .insert(tables.apiKey)
    .values({ id, userId, name: "test", keyHash, keyPrefix: token.slice(0, 12), scopes, rateLimit })
    .run();
  return { id, authorization: `Bearer ${token}` };
}

export function setMaintenance(enabled: boolean): void {
  const value = enabled ? "true" : "false";
  deps.db
    .insert(tables.systemConfig)
    .values({ key: "maintenance_mode", value })
    .onConflictDoUpdate({ target: tables.systemConfig.key, set: { value } })
    .run();
}
