import { createUser, deps, send, sessionCookie, setMaintenance } from "#root/tests/http/gateway-harness.ts";
import { afterAll, afterEach, describe, expect, it, spyOn } from "bun:test";
import { eq } from "drizzle-orm";

import { user } from "#lib/server/db/tables/index.ts";
import * as hooks from "#src/hooks.server.ts";

afterEach(() => setMaintenance(false));
afterAll(() => setMaintenance(false));

const page = await send("/pricing");

const visit = async (path: string, userId?: string) => {
  const response = await send(path, userId ? { headers: { cookie: sessionCookie(userId) } } : {});
  return { status: response.status, location: response.headers.get("location") };
};

const onboarded = (fields: Parameters<typeof createUser>[0] = {}) => {
  const id = createUser(fields);
  deps.db.update(user).set({ onboardingCompleted: true }).where(eq(user.id, id)).run();
  return id;
};

describe("hooks.server.ts exports", () => {
  it("exports handle and handleError", () => {
    expect(hooks.handle).toBeFunction();
    expect(hooks.handleError).toBeFunction();
  });
});

describe("page security headers", () => {
  it.each([
    ["x-content-type-options", "nosniff"],
    ["x-frame-options", "DENY"],
    ["referrer-policy", "strict-origin-when-cross-origin"],
    ["permissions-policy", "camera=(), microphone=(), geolocation=()"],
    ["cross-origin-opener-policy", "same-origin"],
    ["cross-origin-resource-policy", "same-origin"],
  ])("sets %s on a page", (name, value) => {
    expect(page.headers.get(name)).toBe(value);
  });

  it("sets HSTS for HTTPS pages only", async () => {
    expect(page.headers.has("strict-transport-security")).toBe(false);
    const secure = await hooks.handle({
      event: {
        request: new Request("https://vibekit.link/pricing"),
        url: new URL("https://vibekit.link/pricing"),
        route: { id: null },
        locals: {},
        cookies: { get: () => {}, set: () => {}, delete: () => {}, getAll: () => [], serialize: () => "" },
        getClientAddress: () => "203.0.113.10",
      },
      resolve: () => new Response("ok"),
    } as unknown as Parameters<typeof hooks.handle>[0]);
    expect(secure.headers.get("strict-transport-security")).toBe("max-age=63072000; includeSubDomains; preload");
  });

  it("gives API responses the API header set instead", async () => {
    const response = await send("/api/health");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.has("permissions-policy")).toBe(false);
  });
});

describe("maintenance mode", () => {
  it.each(["/api/health", "/api/announcements"])("keeps %s open", async (path) => {
    setMaintenance(true);
    expect((await visit(path)).status).toBe(200);
  });

  it("answers 503 on other API routes only while the config row is true", async () => {
    setMaintenance(true);
    expect((await visit("/api/search?q=abc")).status).toBe(503);
    expect((await send("/pricing")).status).toBe(page.status);
    setMaintenance(false);
    expect((await visit("/api/search?q=abc")).status).toBe(200);
  });

  it("lets an admin with two-factor through", async () => {
    const admin = onboarded({ role: "admin", twoFactorEnabled: true });
    setMaintenance(true);
    expect((await visit("/api/search?q=abc", admin)).status).toBe(200);
  });
});

describe("route guards", () => {
  it.each(["/login", "/register", "/forgot-password", "/reset-password"])(
    "sends a signed-in visitor of %s to /app",
    async (path) => {
      expect(await visit(path, onboarded())).toEqual({ status: 302, location: "/app" });
      expect((await visit(path)).status).toBe(page.status);
    },
  );

  it.each(["/admin", "/admin/users"])("keeps %s for admins", async (path) => {
    expect((await visit(path)).status).toBe(302);
    expect((await visit(path, onboarded())).status).toBe(403);
    expect((await visit(path, onboarded({ role: "admin", twoFactorEnabled: true }))).status).toBe(page.status);
  });

  it.each(["/app", "/app/items"])("sends an anonymous visitor of %s to sign in with the way back", async (path) => {
    expect(await visit(path)).toEqual({ status: 302, location: `/login?next=${encodeURIComponent(path)}` });
  });

  it("redirects to onboarding if not completed", async () => {
    expect(await visit("/app", createUser())).toEqual({ status: 302, location: "/app/onboarding" });
  });

  it("admins skip onboarding redirect", async () => {
    expect((await visit("/app", createUser({ role: "admin", twoFactorEnabled: true }))).status).toBe(page.status);
  });
});

describe("handleError", () => {
  const logged = (error: Error, status: number, kind: "unknown" | "http") => {
    const output = spyOn(process.stdout, "write").mockImplementation(() => true);
    void hooks.handleError({
      error: kind === "unknown" ? error : { status, body: { message: error.message } },
      kind,
      status,
      message: error.message,
      event: { request: new Request("http://localhost/x", { method: "PUT" }), url: new URL("http://localhost/x") },
    } as unknown as Parameters<typeof hooks.handleError>[0]);
    const line = output.mock.calls.join();
    output.mockRestore();
    return line;
  };

  it("logs method, path, status and message of a server error", () => {
    const line = logged(new Error("boom"), 500, "unknown");
    for (const part of ["ERROR", "Server error", "boom", '"method":"PUT"', '"path":"/x"', '"status":500']) {
      expect(line).toContain(part);
    }
  });

  it("includes stack trace for Error instances", () => {
    expect(logged(new Error("boom"), 500, "unknown")).toContain('"stack":"Error: boom');
  });

  it("logs 4xx tersely at warn level without a stack trace", () => {
    const line = logged(new Error("nope"), 404, "http");
    expect(line).toContain("WARN");
    expect(line).not.toContain('"stack"');
  });
});
