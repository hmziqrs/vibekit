import { createUser, errorOf, ORIGIN, postJson, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

const create = (headers: Record<string, string>) =>
  postJson("/api/api-keys", { name: "k", scopes: ["admin"] }, headers);

describe("origin guard on cookie requests", () => {
  it("refuses a cross-site write", async () => {
    const response = await create({ cookie: sessionCookie(createUser()), origin: "https://evil.example" });
    expect(response.status).toBe(403);
    expect((await errorOf(response)).message).toBe("Origin check failed.");
  });

  it("refuses a write without Origin or Sec-Fetch-Site", async () => {
    expect((await create({ cookie: sessionCookie(createUser()) })).status).toBe(403);
  });

  it("accepts the site origin and same-origin fetch metadata", async () => {
    const cookie = sessionCookie(createUser());
    expect((await create({ cookie, origin: ORIGIN })).status).toBe(201);
    expect((await create({ cookie, "sec-fetch-site": "same-origin" })).status).toBe(201);
  });

  it("refuses a cross-site impersonation stop", async () => {
    const response = await postJson(
      "/api/admin/users/any/stop-impersonate",
      { sessionToken: "x" },
      { cookie: sessionCookie(createUser()), origin: "https://evil.example" },
    );
    expect(response.status).toBe(403);
  });
});
