import { afterEach, beforeEach, describe, expect, it, setSystemTime } from "bun:test";

import type { Db } from "#lib/server/db/client.server.ts";
import { checkRateLimit } from "#lib/server/http/rate-limit.server.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

describe("checkRateLimit", () => {
  let db: Db;
  const hit = (key: string, limit: number, windowMs = 60_000) => checkRateLimit(db, { key, limit, windowMs });

  beforeEach(() => {
    db = createTestDb();
  });

  afterEach(() => {
    setSystemTime();
  });

  it("allows requests within the limit", () => {
    expect(hit("allow", 5)).toMatchObject({ allowed: true, remaining: 4, limit: 5 });
  });

  it("tracks remaining requests", () => {
    hit("remaining", 3);
    hit("remaining", 3);

    expect(hit("remaining", 3)).toMatchObject({ allowed: true, remaining: 0 });
  });

  it("blocks requests over the limit and says when to retry", () => {
    hit("block", 2);
    hit("block", 2);

    const result = hit("block", 2);

    expect(result).toMatchObject({ allowed: false, remaining: 0 });
    expect(result.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("resets after the window expires", () => {
    setSystemTime(new Date("2026-05-01T00:00:00Z"));
    hit("reset", 1, 1000);
    expect(hit("reset", 1, 1000).allowed).toBe(false);

    setSystemTime(new Date("2026-05-01T00:00:01.001Z"));

    expect(hit("reset", 1, 1000)).toMatchObject({ allowed: true, remaining: 0 });
  });

  it("tracks different keys independently", () => {
    expect(hit("key-a", 1).allowed).toBe(true);
    expect(hit("key-b", 1).allowed).toBe(true);
    expect(hit("key-a", 1).allowed).toBe(false);
    expect(hit("key-b", 1).allowed).toBe(false);
  });
});
