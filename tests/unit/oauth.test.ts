import { afterAll, afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

import { user } from "#lib/server/db/tables/index.ts";
import { stubGlobal, unstubAllGlobals } from "#root/tests/helpers/bun-compat.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

await mock.module("arctic", () => ({
  generateCodeVerifier: mock().mockReturnValue("mock-code-verifier"),
  generateState: mock().mockReturnValue("mock-state-value"),
}));

const database = temporaryDatabase();
database.db.insert(user).values({ id: "user-1", name: "Ada", email: "ada@example.com" }).run();

afterAll(() => {
  database.remove();
});

describe("oauth module", () => {
  it("exports all required functions", async () => {
    const mod = await import("#lib/domains/integrations/oauth.server.ts");
    expect(typeof mod.generateOAuthState).toBe("function");
    expect(typeof mod.consumeOAuthState).toBe("function");
    expect(typeof mod.getAuthorizationUrl).toBe("function");
    expect(typeof mod.exchangeCodeForTokens).toBe("function");
    expect(typeof mod.generateOAuthParams).toBe("function");
    expect(typeof mod.cleanupExpiredOAuthStates).toBe("function");
  });
});

describe("generateOAuthState", () => {
  it("stores state data and returns state string", async () => {
    const { consumeOAuthState, generateOAuthState } = await import("#lib/domains/integrations/oauth.server.ts");

    const state = await generateOAuthState(database.db, {
      codeVerifier: "verifier-123",
      provider: "github",
      redirectUrl: "/settings",
      userId: "user-1",
    });

    expect(state).toBe("mock-state-value");
    expect(await consumeOAuthState(database.db, state)).toEqual({
      codeVerifier: "verifier-123",
      provider: "github",
      redirectUrl: "/settings",
      userId: "user-1",
    });
    expect(await consumeOAuthState(database.db, state)).toBeNull();
  });
});

describe("consumeOAuthState", () => {
  it("returns null for unknown state", async () => {
    const { consumeOAuthState } = await import("#lib/domains/integrations/oauth.server.ts");

    const data = await consumeOAuthState(database.db, "nonexistent-state");
    expect(data).toBeNull();
  });
});

describe("getAuthorizationUrl", () => {
  it("throws for unknown provider", async () => {
    const { getAuthorizationUrl } = await import("#lib/domains/integrations/oauth.server.ts");

    expect(() => getAuthorizationUrl("unknown-provider", "state-123", "verifier", {}, "https://app.com")).toThrow(
      "Unknown provider",
    );
  });

  it("throws for missing client ID", async () => {
    const { getAuthorizationUrl } = await import("#lib/domains/integrations/oauth.server.ts");

    expect(() => getAuthorizationUrl("github", "state-123", "verifier", {}, "https://app.com")).toThrow(
      "Missing client ID",
    );
  });

  it("builds correct authorization URL", async () => {
    const { getAuthorizationUrl } = await import("#lib/domains/integrations/oauth.server.ts");

    const url = getAuthorizationUrl(
      "github",
      "test-state",
      "test-verifier",
      { GITHUB_CLIENT_ID: "client-123" },
      "https://app.com",
    );

    expect(url.toString()).toContain("https://github.com/login/oauth/authorize");
    expect(url.searchParams.get("client_id")).toBe("client-123");
    expect(url.searchParams.get("state")).toBe("test-state");
    const challenge = new Bun.CryptoHasher("sha256").update("test-verifier").digest("base64url");
    expect(url.searchParams.get("code_challenge")).toBe(challenge);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("redirect_uri")).toBe("https://app.com/api/integrations/callback/github");
  });

  it("includes scopes from provider", async () => {
    const { getAuthorizationUrl } = await import("#lib/domains/integrations/oauth.server.ts");

    const url = getAuthorizationUrl(
      "github",
      "state",
      "verifier",
      { GITHUB_CLIENT_ID: "client-123" },
      "https://app.com",
    );

    expect(url.searchParams.get("scope")).toBe("repo read:org user:email");
  });
});

describe("exchangeCodeForTokens", () => {
  beforeEach(() => {
    mock.restore();
  });
  afterEach(() => {
    unstubAllGlobals();
  });

  it("throws for unknown provider", async () => {
    const { exchangeCodeForTokens } = await import("#lib/domains/integrations/oauth.server.ts");

    await expect(exchangeCodeForTokens("unknown", "code", "verifier", {}, "https://app.com")).rejects.toThrow(
      "Unknown provider",
    );
  });

  it("throws for missing credentials", async () => {
    const { exchangeCodeForTokens } = await import("#lib/domains/integrations/oauth.server.ts");

    await expect(exchangeCodeForTokens("github", "code", "verifier", {}, "https://app.com")).rejects.toThrow(
      "Missing credentials",
    );
  });

  it("throws on non-ok response from token endpoint", async () => {
    const { exchangeCodeForTokens } = await import("#lib/domains/integrations/oauth.server.ts");

    stubGlobal(
      "fetch",
      mock().mockResolvedValue({
        ok: false,
        status: 400,
        text: () => Promise.resolve("invalid_grant"),
      }),
    );

    await expect(
      exchangeCodeForTokens(
        "github",
        "bad-code",
        "verifier",
        { GITHUB_CLIENT_ID: "id", GITHUB_CLIENT_SECRET: "secret" },
        "https://app.com",
      ),
    ).rejects.toThrow("Token exchange failed");
  });

  it("returns tokens on success", async () => {
    const { exchangeCodeForTokens } = await import("#lib/domains/integrations/oauth.server.ts");

    const mockTokens = {
      access_token: "ghu_123",
      expires_in: 3600,
      refresh_token: "ghr_456",
      scope: "repo",
      token_type: "bearer",
    };

    stubGlobal(
      "fetch",
      mock().mockResolvedValue({
        json: () => Promise.resolve(mockTokens),
        ok: true,
      }),
    );

    const result = await exchangeCodeForTokens(
      "github",
      "valid-code",
      "verifier",
      { GITHUB_CLIENT_ID: "id", GITHUB_CLIENT_SECRET: "secret" },
      "https://app.com",
    );

    expect(result.accessToken).toBe("ghu_123");
    expect(result.expiresIn).toBe(3600);
    expect(result.refreshToken).toBe("ghr_456");
    expect(result.scope).toBe("repo");
  });

  it("sends correct request body", async () => {
    const { exchangeCodeForTokens } = await import("#lib/domains/integrations/oauth.server.ts");
    const mockFetch = mock().mockResolvedValue({
      json: () => Promise.resolve({ access_token: "token" }),
      ok: true,
    });
    stubGlobal("fetch", mockFetch);

    await exchangeCodeForTokens(
      "github",
      "auth-code",
      "verifier-xyz",
      { GITHUB_CLIENT_ID: "my-id", GITHUB_CLIENT_SECRET: "my-secret" },
      "https://app.com",
    );

    const [url, options] = mockFetch.mock.calls[0] ?? [];
    expect(url).toBe("https://github.com/login/oauth/access_token");
    expect(options.method).toBe("POST");
    const body = options.body as URLSearchParams;
    expect(body.get("client_id")).toBe("my-id");
    expect(body.get("client_secret")).toBe("my-secret");
    expect(body.get("code")).toBe("auth-code");
    expect(body.get("code_verifier")).toBe("verifier-xyz");
    expect(body.get("grant_type")).toBe("authorization_code");
  });
});

describe("generateOAuthParams", () => {
  it("returns codeVerifier and state", async () => {
    const { generateOAuthParams } = await import("#lib/domains/integrations/oauth.server.ts");

    const params = generateOAuthParams();
    expect(params.codeVerifier).toBe("mock-code-verifier");
    expect(params.state).toBe("mock-state-value");
  });
});
