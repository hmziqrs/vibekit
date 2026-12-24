import { describe, expect, it } from "bun:test";

import { checkRateLimit, rateLimitHeaders } from "#lib/server/http/rate-limit.server.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const db = createTestDb();
const hit = (key: string, limit: number, windowMs = 60_000) => checkRateLimit(db, { key, limit, windowMs });

describe("per-key API rate limiting", () => {
  it("allows requests within the limit", () => {
    expect(hit("within", 5)).toMatchObject({ allowed: true, remaining: 4 });
  });

  it("blocks requests over the limit", () => {
    hit("block", 2);
    hit("block", 2);
    expect(hit("block", 2)).toMatchObject({ allowed: false, remaining: 0 });
  });

  it("counts different keys independently", () => {
    hit("first", 1);
    expect(hit("first", 1).allowed).toBe(false);
    expect(hit("second", 1).allowed).toBe(true);
  });

  it("allows requests again after the window expires", async () => {
    hit("reset", 1, 5);
    expect(hit("reset", 1, 5).allowed).toBe(false);
    await Bun.sleep(10);
    expect(hit("reset", 1, 5).allowed).toBe(true);
  });

  it("keeps the count in the database so another caller sees it", () => {
    hit("apikey:test-key-id-123", 1);
    const second = checkRateLimit(db, { key: "apikey:test-key-id-123", limit: 1, windowMs: 60_000 });
    expect(second.allowed).toBe(false);
  });

  it("reports the remaining count for response headers", () => {
    expect(rateLimitHeaders(hit("remaining", 10))["X-RateLimit-Remaining"]).toBe("9");
    expect(rateLimitHeaders(hit("remaining", 10))["X-RateLimit-Remaining"]).toBe("8");
    const third = hit("remaining", 10);
    expect(third).toMatchObject({ allowed: true, remaining: 7 });
  });
});
