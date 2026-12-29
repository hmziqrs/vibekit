import { describe, expect, it } from "bun:test";

import { getVisitorHash } from "#lib/domains/analytics/visitor-hash.server.ts";

Object.assign(process.env, {
  ORIGIN: "http://localhost:3000",
  BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-better-auth",
  VISITOR_HASH_KEY: "vibekit-test-visitor-hash-key-0123456789",
});

describe("visitor hash privacy", () => {
  it("produces a 64 character hex string", async () => {
    expect(await getVisitorHash("127.0.0.1", "Mozilla/5.0")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is deterministic for the same visitor", async () => {
    const first = await getVisitorHash("192.168.1.1", "Chrome/120");

    expect(await getVisitorHash("192.168.1.1", "Chrome/120")).toBe(first);
  });

  it("differs between visitors", async () => {
    expect(await getVisitorHash("1.1.1.1", "Firefox")).not.toBe(await getVisitorHash("2.2.2.2", "Chrome"));
  });

  it("does not leak the address or user agent", async () => {
    const hash = await getVisitorHash("10.0.0.42", "SensitiveBrowser/1.0");

    expect(hash).not.toContain("10.0.0.42");
    expect(hash).not.toContain("SensitiveBrowser");
  });

  it("handles empty input", async () => {
    expect(await getVisitorHash("", "")).toHaveLength(64);
  });
});
