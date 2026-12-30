import { describe, expect, it, spyOn } from "bun:test";

import { completeOAuth } from "#lib/domains/integrations/service.server.ts";
import { user } from "#lib/server/db/tables/index.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { generateOAuthState } from "#lib/domains/integrations/oauth.server.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

process.env["BETTER_AUTH_SECRET"] = "test-secret-for-encryption-min-32-chars!!";

describe("Link preview SSRF protection", () => {
  it("blocks localhost", async () => {
    const { linkPreviewSchema } = await import("#lib/domains/blog/contract.ts");
    const result = linkPreviewSchema.safeParse({ url: "http://localhost:3000/admin" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toContain("internal or private");
    }
  });

  it("blocks 127.0.0.1", async () => {
    const { linkPreviewSchema } = await import("#lib/domains/blog/contract.ts");
    const result = linkPreviewSchema.safeParse({ url: "http://127.0.0.1/admin" });
    expect(result.success).toBe(false);
  });

  it("blocks 0.0.0.0", async () => {
    const { linkPreviewSchema } = await import("#lib/domains/blog/contract.ts");
    const result = linkPreviewSchema.safeParse({ url: "http://0.0.0.0/debug" });
    expect(result.success).toBe(false);
  });

  it("blocks cloud metadata endpoint", async () => {
    const { linkPreviewSchema } = await import("#lib/domains/blog/contract.ts");
    const result = linkPreviewSchema.safeParse({ url: "http://169.254.169.254/latest/meta-data/" });
    expect(result.success).toBe(false);
  });

  it("blocks GCP metadata", async () => {
    const { linkPreviewSchema } = await import("#lib/domains/blog/contract.ts");
    const result = linkPreviewSchema.safeParse({ url: "http://metadata.google.internal/" });
    expect(result.success).toBe(false);
  });

  it("blocks IPv6 localhost", async () => {
    const { linkPreviewSchema } = await import("#lib/domains/blog/contract.ts");
    const result = linkPreviewSchema.safeParse({ url: "http://[::1]/admin" });
    expect(result.success).toBe(false);
  });

  it("blocks 10.x private range", async () => {
    const { linkPreviewSchema } = await import("#lib/domains/blog/contract.ts");
    const result = linkPreviewSchema.safeParse({ url: "http://10.0.0.1/internal" });
    expect(result.success).toBe(false);
  });

  it("blocks 172.16.x private range", async () => {
    const { linkPreviewSchema } = await import("#lib/domains/blog/contract.ts");
    const result = linkPreviewSchema.safeParse({ url: "http://172.16.0.1/internal" });
    expect(result.success).toBe(false);
  });

  it("blocks 192.168.x private range", async () => {
    const { linkPreviewSchema } = await import("#lib/domains/blog/contract.ts");
    const result = linkPreviewSchema.safeParse({ url: "http://192.168.1.1/router" });
    expect(result.success).toBe(false);
  });

  it("allows public URLs", async () => {
    const { linkPreviewSchema } = await import("#lib/domains/blog/contract.ts");
    const result = linkPreviewSchema.safeParse({ url: "https://example.com/blog/post" });
    expect(result.success).toBe(true);
  });

  it("allows public HTTP URLs", async () => {
    const { linkPreviewSchema } = await import("#lib/domains/blog/contract.ts");
    const result = linkPreviewSchema.safeParse({ url: "http://example.com/page" });
    expect(result.success).toBe(true);
  });

  it("rejects non-URL strings", async () => {
    const { linkPreviewSchema } = await import("#lib/domains/blog/contract.ts");
    const result = linkPreviewSchema.safeParse({ url: "not-a-url" });
    expect(result.success).toBe(false);
  });
});

describe("Invoice pagination parameters", () => {
  const limitFor = (limit: string | null) => parsePagination({ limit }).limit;

  it("clamps limit to max 100", () => {
    expect(limitFor("500")).toBe(100);
  });

  it("clamps limit to min 1", () => {
    expect(limitFor("0")).toBe(1);
  });

  it("defaults to 20 when no limit provided", () => {
    expect(limitFor("")).toBe(20);
  });

  it("starts at offset 0 for a page below 1", () => {
    expect(parsePagination({ page: "-5" }).offset).toBe(0);
  });

  it("defaults to offset 0 when no page is provided", () => {
    expect(parsePagination({}).offset).toBe(0);
  });

  it("uses a provided valid limit and page", () => {
    expect(parsePagination({ limit: "50", page: "3" })).toMatchObject({ limit: 50, offset: 100 });
  });
});

describe("OAuth callback redirect validation", () => {
  const fallback = "/app/settings/integrations";

  async function redirectFor(redirectUrl: string): Promise<string> {
    const db = createTestDb();
    db.insert(user).values({ id: "user-1", name: "U", email: "u@example.test" }).run();
    const state = await generateOAuthState(db, {
      codeVerifier: "verifier",
      provider: "github",
      redirectUrl,
      userId: "user-1",
    });
    const tokens = spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(() => Promise.resolve(Response.json({ access_token: "token" })), fetch),
    );
    const env = { origin: "https://vibekit.link", providerEnv: { GITHUB_CLIENT_ID: "id", GITHUB_CLIENT_SECRET: "s" } };
    const location = await completeOAuth({ db, env }, "github", { code: "code", state });
    tokens.mockRestore();
    return location;
  }

  it("allows relative paths", async () => {
    expect(await redirectFor(fallback)).toBe(fallback);
    expect(await redirectFor("/dashboard")).toBe("/dashboard");
  });

  it("blocks protocol-relative URLs", async () => {
    expect(await redirectFor("//evil.example")).toBe(fallback);
    expect(await redirectFor("//attacker.example/steal")).toBe(fallback);
  });

  it("blocks absolute URLs", async () => {
    expect(await redirectFor("https://evil.example")).toBe(fallback);
    expect(await redirectFor("http://localhost:3000")).toBe(fallback);
  });

  it("defaults to the integrations page for invalid redirects", async () => {
    expect(await redirectFor("")).toBe(fallback);
    expect(await redirectFor("javascript:alert(1)")).toBe(fallback);
  });
});
