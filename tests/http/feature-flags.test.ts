import { createUser, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

const cookie = sessionCookie(createUser({ role: "admin", twoFactorEnabled: true }));
const root = "/api/admin/feature-flags";

function call(method: string, path: string, body?: unknown) {
  return send(path, {
    method,
    headers: { cookie, origin: ORIGIN, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

describe("admin feature flags", () => {
  it("creates, reads, updates, switches and deletes a flag", async () => {
    const created = await call("POST", root, { key: "beta", name: "Beta" });
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ key: "beta" });
    expect(await (await call("PATCH", `${root}/beta`, { rolloutPercentage: 100 })).json()).toEqual({ key: "beta" });
    expect(await (await call("POST", `${root}/beta/toggle`, { enabled: true })).json()).toEqual({
      enabled: true,
      key: "beta",
    });
    expect(await (await call("GET", `${root}/beta`)).json()).toMatchObject({ enabled: true, rolloutPercentage: 100 });
    const { flags } = (await (await call("GET", `${root}?enabled=true`)).json()) as { flags: { key: string }[] };
    expect(flags.map((flag) => flag.key)).toContain("beta");
    expect(await (await call("POST", `${root}/beta/kill-switch`)).json()).toEqual({ key: "beta", killSwitch: true });
    expect(await (await call("DELETE", `${root}/beta`)).json()).toEqual({ deleted: true, key: "beta" });
    expect((await call("GET", `${root}/beta`)).status).toBe(404);
  });

  it("rejects invalid input with the field path", async () => {
    const response = await call("POST", root, { name: "No key" });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "bad_request", details: [{ path: "key" }] } });
  });
});
