import { createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { afterAll, describe, expect, it, spyOn } from "bun:test";
import { eq } from "drizzle-orm";

import { decryptToken } from "#lib/server/crypto.ts";
import * as tables from "#lib/server/db/tables/index.ts";

const previous = deps.env.providerEnv;
deps.env.providerEnv = { ...previous, GITHUB_CLIENT_ID: "client", GITHUB_CLIENT_SECRET: "secret" };
afterAll(() => {
  deps.env.providerEnv = previous;
});

const person = () => {
  const id = createUser();
  return { id, cookie: sessionCookie(id) };
};

const call = (who: { cookie: string }, method: string, path: string) =>
  send(path, { method, headers: { cookie: who.cookie, origin: ORIGIN, "content-length": "0" } });

async function startConnect(who: { cookie: string }): Promise<URL> {
  const response = await call(who, "POST", "/api/integrations/connect/github");
  return new URL(((await response.json()) as { url: string }).url);
}

const answer = (body: unknown) =>
  spyOn(globalThis, "fetch").mockImplementation((() =>
    Promise.resolve(Response.json(body))) as unknown as typeof fetch);

describe("integration OAuth", () => {
  it("b:B07 stores the state it sends, so the callback connects the account", async () => {
    const who = person();
    const url = await startConnect(who);
    const exchange = answer({ access_token: "gho_token", scope: "repo read:org" });
    const response = await send(`/api/integrations/callback/github?code=abc&state=${url.searchParams.get("state")}`);
    const sent = exchange.mock.calls[0]?.[1]?.body as URLSearchParams | undefined;
    exchange.mockRestore();
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/app/settings/integrations");
    const row = deps.db.select().from(tables.integration).where(eq(tables.integration.userId, who.id)).get();
    expect(await decryptToken(row?.accessToken ?? "")).toBe("gho_token");
    const digest = new Bun.CryptoHasher("sha256").update(sent?.get("code_verifier") ?? "").digest("base64url");
    expect(url.searchParams.get("code_challenge")).toBe(digest);
  });

  it("b:B29 keeps the status response of an owned integration", async () => {
    const who = person();
    const url = await startConnect(who);
    const exchange = answer({ access_token: "gho_status" });
    await send(`/api/integrations/callback/github?code=abc&state=${url.searchParams.get("state")}`);
    const row = deps.db.select().from(tables.integration).where(eq(tables.integration.userId, who.id)).get();
    const response = await call(who, "GET", `/api/integrations/${row?.id}/status`);
    exchange.mockRestore();
    expect(await response.json()).toEqual({ id: row?.id, provider: "github", status: "active" });
  });
});
