import { send } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

describe("terms versioning", () => {
  it("CURRENT_TERMS_VERSION is a non-empty string", async () => {
    const { CURRENT_TERMS_VERSION } = await import("#lib/domains/users/terms.server.ts");
    expect(CURRENT_TERMS_VERSION).toBeTruthy();
    expect(typeof CURRENT_TERMS_VERSION).toBe("string");
  });

  it("needsTermsAcceptance returns true for null version", async () => {
    const { needsTermsAcceptance } = await import("#lib/domains/users/terms.server.ts");
    expect(needsTermsAcceptance(null)).toBe(true);
  });

  it("needsTermsAcceptance returns true for different version", async () => {
    const { needsTermsAcceptance } = await import("#lib/domains/users/terms.server.ts");
    expect(needsTermsAcceptance("0")).toBe(true);
    expect(needsTermsAcceptance("999")).toBe(true);
  });

  it("needsTermsAcceptance returns false for current version", async () => {
    const { needsTermsAcceptance, CURRENT_TERMS_VERSION } = await import("#lib/domains/users/terms.server.ts");
    expect(needsTermsAcceptance(CURRENT_TERMS_VERSION)).toBe(false);
  });
});

describe("terms API endpoints", () => {
  it("GET /api/terms/status requires auth", async () => {
    expect((await send("/api/terms/status")).status).toBe(401);
  });

  it("POST /api/terms/accept requires auth", async () => {
    const response = await send("/api/terms/accept", {
      method: "POST",
      headers: { origin: "http://localhost:3000", "content-length": "0" },
    });

    expect(response.status).toBe(401);
  });
});
