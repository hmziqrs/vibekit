import { describe, expect, it } from "bun:test";

import { clientAddress } from "#lib/server/http/client-ip.server.ts";

const request = (headers: Record<string, string> = {}) => new Request("http://localhost/", { headers });
const chained = () => request({ "x-forwarded-for": "203.0.113.1, 10.0.0.1" });

describe("clientAddress", () => {
  it("takes the last untrusted x-forwarded-for hop from a trusted proxy", () => {
    expect(clientAddress(chained(), "127.0.0.1")).toBe("10.0.0.1");
    expect(clientAddress(chained(), "127.0.0.1", ["127.0.0.1", "10.0.0.1"])).toBe("203.0.113.1");
  });

  it("uses the socket peer when there is no forwarded header", () => {
    expect(clientAddress(request(), "203.0.113.10")).toBe("203.0.113.10");
    expect(clientAddress(request(), "::ffff:203.0.113.10")).toBe("203.0.113.10");
  });

  it("ignores forwarded headers from an untrusted peer", () => {
    expect(clientAddress(chained(), "203.0.113.50")).toBe("203.0.113.50");
  });

  it("answers unknown when there is no socket address", () => {
    expect(clientAddress(chained(), null)).toBe("unknown");
    expect(clientAddress(request(), "")).toBe("unknown");
  });
});
