import {
  createUser,
  createKey,
  deps,
  errorOf,
  ORIGIN,
  postJson,
  send,
  sessionCookie,
  setMaintenance,
} from "#root/tests/http/gateway-harness.ts";
import { afterAll, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { apiKey, apiKeyUsageLog, rateLimitLog } from "#lib/server/db/tables/index.ts";
import { checkedAddresses, safeFetch, SafeFetchError, sendPinned } from "#lib/server/http/safe-fetch.server.ts";
import { getVisitorHash } from "#lib/domains/analytics/visitor-hash.server.ts";

const limitedKeys = () =>
  deps.db
    .select()
    .from(rateLimitLog)
    .all()
    .map((row) => row.key);

describe("outbound fetch", () => {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: () => new Response(null, { status: 302, headers: { location: "http://127.0.0.1:1/private" } }),
  });
  afterAll(() => server.stop(true));

  it("b:B15 refuses private, loopback, mapped and link-local targets", async () => {
    for (const url of [
      "https://127.0.0.1/",
      "https://10.1.2.3/",
      "https://169.254.169.254/latest",
      "https://[::1]/",
      "https://[::ffff:127.0.0.1]/",
      "https://2130706433/",
    ]) {
      await expect(safeFetch(url)).rejects.toBeInstanceOf(SafeFetchError);
    }
  });

  it("b:B15 refuses a name when any of its addresses is private", async () => {
    const resolve = () => Promise.resolve(["93.184.216.34", "192.168.1.5"]);
    await expect(checkedAddresses(new URL("https://rebind.example/"), resolve)).rejects.toBeInstanceOf(SafeFetchError);
  });

  it("b:B15 refuses plain http and embedded credentials", async () => {
    await expect(safeFetch("http://example.com/")).rejects.toThrow("protocol");
    await expect(safeFetch("https://user:pass@example.com/")).rejects.toThrow("credentials");
  });

  it("b:B15 connects to the checked address and returns a redirect without following it", async () => {
    const url = new URL(`http://pinned.invalid:${server.port}/`);
    const response = await sendPinned(url, "127.0.0.1", {}, AbortSignal.timeout(2000));
    expect(response.status).toBe(302);
  });
});

describe("request limits", () => {
  it("b:B41 accepts a body above the old 512 KiB default", async () => {
    const response = await postJson("/api/_test/public", { text: "a".repeat(600_000) });
    expect(response.status).toBe(200);
  });

  it("b:B41 refuses a body above the route limit before reading it", async () => {
    const response = await postJson("/api/_test/public", "{}", { "content-length": "1048577" });
    expect(response.status).toBe(413);
    expect((await errorOf(response)).code).toBe("payload_too_large");
  });
});

describe("client address", () => {
  it("A-10 ignores the CDN client header and forwarded headers from an untrusted peer", async () => {
    const headers = { [["cf", "connecting-ip"].join("-")]: "198.51.100.1", "x-forwarded-for": "198.51.100.2" };
    await postJson("/api/_test/limited", {}, headers, { peer: "203.0.113.50" });
    expect(limitedKeys()).toContain("test-limited:ip:203.0.113.50");
  });

  it("A-10 takes the forwarded address from a trusted proxy", async () => {
    await postJson("/api/_test/limited", {}, { "x-forwarded-for": "198.51.100.3" }, { peer: "127.0.0.1" });
    expect(limitedKeys()).toContain("test-limited:ip:198.51.100.3");
  });

  it("A-31 counts one IPv6 /64 as one client", async () => {
    await postJson("/api/_test/limited", {}, {}, { peer: "2001:db8:1:2::1" });
    await postJson("/api/_test/limited", {}, {}, { peer: "2001:db8:1:2:ffff::9" });
    expect(limitedKeys().filter((key) => key.includes("2001:db8"))).toEqual(["test-limited:ip:2001:db8:1:2::/64"]);
  });

  it("c:B47 keys the visitor hash so it is not a plain digest of address and agent", async () => {
    const hash = await getVisitorHash("203.0.113.1", "agent");
    const plain = new Bun.CryptoHasher("sha256").update("203.0.113.1:agent").digest("hex");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toBe(plain);
  });
});

describe("rate limiter", () => {
  it("A-37 sends Retry-After with a 429", async () => {
    const peer = "203.0.113.60";
    for (let index = 0; index < 3; index++) await postJson("/api/_test/limited", {}, {}, { peer });
    const response = await postJson("/api/_test/limited", {}, {}, { peer });
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("b:B31 keeps one bucket per route", async () => {
    const peer = "203.0.113.61";
    for (let index = 0; index < 4; index++) await postJson("/api/_test/limited", {}, {}, { peer });
    const response = await postJson("/api/_test/other", {}, {}, { peer });
    expect(response.status).toBe(200);
  });
});

describe("origin guard", () => {
  const cookie = () => sessionCookie(createUser());

  it("A-38 refuses a cross-origin write that carries a session cookie", async () => {
    const response = await postJson("/api/_test/session", {}, { cookie: cookie(), origin: "https://evil.example" });
    expect(response.status).toBe(403);
    expect((await errorOf(response)).message).toBe("Origin check failed.");
  });

  it("c:B04 refuses a cookie write without Origin or same-origin fetch metadata", async () => {
    const session = cookie();
    expect((await postJson("/api/_test/session", {}, { cookie: session })).status).toBe(403);
    expect(
      (await postJson("/api/_test/session", {}, { cookie: session, "sec-fetch-site": "same-origin" })).status,
    ).toBe(200);
    expect((await postJson("/api/_test/session", {}, { cookie: session, origin: ORIGIN })).status).toBe(200);
  });
});

describe("API keys without an execution context", () => {
  const owner = () => createUser();

  for (const id of ["A-02", "b:B01", "c:B02", "c:B42"]) {
    it(`${id} answers a key request and records its use without an execution context`, async () => {
      const key = createKey(owner(), ["admin"]);
      const response = await postJson("/api/_test/key", {}, { authorization: key.authorization });
      await Bun.sleep(5);
      expect(response.status).toBe(200);
      const used = deps.db.select().from(apiKey).where(eq(apiKey.id, key.id)).get();
      const log = deps.db.select().from(apiKeyUsageLog).where(eq(apiKeyUsageLog.apiKeyId, key.id)).all();
      expect(used?.requestCount).toBe(1);
      expect(log.map((row) => [row.endpoint, row.statusCode])).toEqual([["/api/_test/key", 200]]);
    });
  }
});

describe("malformed input", () => {
  for (const id of ["A-14", "b:B14", "c:B44"]) {
    it(`${id} answers 400 to malformed JSON`, async () => {
      const response = await postJson("/api/_test/public", "{not json");
      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("bad_request");
    });
  }
});

describe("one error envelope", () => {
  afterAll(() => setMaintenance(false));

  it("A-15 hides internal error text behind the internal envelope", async () => {
    const response = await send("/api/_test/broken");
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: { code: "internal", message: "Internal Server Error", status: 500 },
    });
  });

  it("A-42 answers 404 not_found to an unknown path", async () => {
    const response = await send("/api/nothing-here");
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("A-44 answers 404 not_found to an undeclared method on a declared path", async () => {
    const response = await send("/api/_test/public", { method: "DELETE" });
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("c:B09 answers maintenance in the same envelope with Retry-After", async () => {
    setMaintenance(true);
    const response = await postJson("/api/_test/public", {});
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("300");
    expect((await errorOf(response)).details).toEqual({ reason: "maintenance" });
  });

  it("c:B51 lets health and admins with two-factor through maintenance", async () => {
    setMaintenance(true);
    const admin = sessionCookie(createUser({ role: "admin", twoFactorEnabled: true }));
    expect((await postJson("/api/_test/admin", {}, { cookie: admin, origin: ORIGIN })).status).toBe(200);
    expect((await send("/api/health")).status).not.toBe(503);
  });
});
