import { createKey, createUser, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

const cookie = sessionCookie(createUser({ role: "admin", twoFactorEnabled: true }));

function call(method: string, path: string, body?: unknown) {
  return send(path, {
    method,
    headers: { cookie, origin: ORIGIN, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

describe("admin config", () => {
  it("lists every known key with its default", async () => {
    const rows = (await (await call("GET", "/api/admin/config")).json()) as { key: string; value: string }[];
    expect(rows.map((row) => row.key).toSorted()).toEqual([
      "blog_comments_enabled",
      "file_upload_max_mb",
      "maintenance_message",
      "maintenance_mode",
      "registration_enabled",
    ]);
  });

  it("saves a value and rejects unknown keys and bad booleans", async () => {
    const saved = await call("PATCH", "/api/admin/config/file_upload_max_mb", { value: "25" });
    expect(await saved.json()).toEqual({ key: "file_upload_max_mb", value: "25" });
    expect((await call("PATCH", "/api/admin/config/nope", { value: "1" })).status).toBe(400);
    expect((await call("PATCH", "/api/admin/config/constructor", { value: "1" })).status).toBe(400);
    expect((await call("PATCH", "/api/admin/config/registration_enabled", { value: "yes" })).status).toBe(400);
    expect((await call("PATCH", "/api/admin/config/registration_enabled", {})).status).toBe(400);
  });

  it("is closed to anonymous callers, users and keys", async () => {
    expect((await send("/api/admin/config")).status).toBe(401);
    const userCookie = sessionCookie(createUser());
    expect((await send("/api/admin/config", { headers: { cookie: userCookie } })).status).toBe(403);
    const { authorization } = createKey(createUser({ role: "admin", twoFactorEnabled: true }), ["admin"]);
    expect((await send("/api/admin/config", { headers: { authorization } })).status).toBe(403);
  });
});
