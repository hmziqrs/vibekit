import { createKey, createUser, errorOf, postJson } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

describe("rate limit", () => {
  it("answers 429 to request N+1 and counts down the headers before it", async () => {
    const peer = "203.0.113.70";
    const seen: (string | null)[] = [];
    for (let index = 0; index < 3; index++) {
      const response = await postJson("/api/_test/limited", {}, {}, { peer });
      expect(response.status).toBe(200);
      expect(response.headers.get("x-ratelimit-limit")).toBe("3");
      seen.push(response.headers.get("x-ratelimit-remaining"));
    }
    expect(seen).toEqual(["2", "1", "0"]);
    const refused = await postJson("/api/_test/limited", {}, {}, { peer });
    expect(refused.status).toBe(429);
    expect((await errorOf(refused)).code).toBe("rate_limited");
  });

  it("limits an API key by its own bucket", async () => {
    const key = createKey(createUser(), ["admin"], 2);
    const headers = { authorization: key.authorization };
    const statuses: number[] = [];
    for (let index = 0; index < 3; index++) statuses.push((await postJson("/api/_test/key", {}, headers)).status);
    expect(statuses).toEqual([200, 200, 429]);
  });
});
