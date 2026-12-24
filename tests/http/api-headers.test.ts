import { createUser, ORIGIN, postJson, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

const EXPECTED: [string, string][] = [
  ["cross-origin-opener-policy", "same-origin"],
  ["cross-origin-resource-policy", "same-origin"],
  ["origin-agent-cluster", "?1"],
  ["referrer-policy", "no-referrer"],
  ["strict-transport-security", "max-age=63072000; includeSubDomains; preload"],
  ["x-content-type-options", "nosniff"],
  ["x-dns-prefetch-control", "off"],
  ["x-download-options", "noopen"],
  ["x-frame-options", "DENY"],
  ["x-permitted-cross-domain-policies", "none"],
  ["x-xss-protection", "0"],
];

function expectApiHeaders(response: Response, status: number) {
  expect(response.status).toBe(status);
  expect(EXPECTED.map(([name]) => [name, response.headers.get(name)])).toEqual(EXPECTED);
  expect(response.headers.get("permissions-policy")).toBeNull();
}

describe("API response headers", () => {
  it("are all present on a success", async () => {
    expectApiHeaders(await postJson("/api/_test/public", {}), 200);
  });

  it("are all present on an access refusal", async () => {
    expectApiHeaders(await postJson("/api/_test/session", {}), 401);
  });

  it("are all present on a server error", async () => {
    expectApiHeaders(await send("/api/_test/broken"), 500);
  });

  it("are all present on a 404", async () => {
    expectApiHeaders(await send("/api/nothing-here"), 404);
  });

  it("are all present on a declared and a streamed 413", async () => {
    expectApiHeaders(await postJson("/api/_test/public", "{}", { "content-length": "2000000" }), 413);
    const body = new Blob(["a".repeat(1_100_000)]).stream();
    const headers = { "content-type": "application/json", origin: ORIGIN };
    expectApiHeaders(await send("/api/_test/public", { method: "POST", body, headers }), 413);
  });

  it("are all present on a 429", async () => {
    const peer = "192.0.2.41";
    for (let index = 0; index < 3; index++) await postJson("/api/_test/limited", {}, {}, { peer });
    expectApiHeaders(await postJson("/api/_test/limited", {}, {}, { peer }), 429);
  });

  it("are all present on a refused origin", async () => {
    const headers = { cookie: sessionCookie(createUser()), origin: "https://evil.example" };
    expectApiHeaders(await postJson("/api/_test/session", {}, headers), 403);
  });
});
