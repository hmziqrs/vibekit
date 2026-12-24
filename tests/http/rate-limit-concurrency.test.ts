import { postJson } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

describe("rate limit under concurrency", () => {
  it("accepts at most 10 of 50 parallel requests at limit 10", async () => {
    const responses = await Promise.all(
      Array.from({ length: 50 }, () => postJson("/api/_test/burst", {}, {}, { peer: "203.0.113.80" })),
    );
    const accepted = responses.filter((response) => response.status === 200);
    const refused = responses.filter((response) => response.status === 429);
    expect(accepted).toHaveLength(10);
    expect(refused).toHaveLength(40);
  });
});
