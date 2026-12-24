import { createKey, createUser, send } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

describe("per-key rate limit", () => {
  it("answers 429 with Retry-After on the request past the key's limit", async () => {
    const { authorization } = createKey(createUser(), ["admin"], 2);
    const call = () => send("/api/api-keys", { headers: { authorization } });
    expect((await call()).status).toBe(200);
    expect((await call()).status).toBe(200);
    const refused = await call();
    expect(refused.status).toBe(429);
    expect(refused.headers.get("x-ratelimit-limit")).toBe("2");
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});
