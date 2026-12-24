import { deps, ORIGIN } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

import type { createAuth } from "#lib/domains/auth/instance.server.ts";

const instance = await import("#lib/domains/auth/instance.server.ts");
const { createEmailService } = await import("#lib/server/email/index.ts");

const GET_SESSION_LIMIT = 300;

function limitedAuth(): ReturnType<typeof createAuth> {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    return instance.createAuth({
      baseURL: ORIGIN,
      db: deps.db,
      email: createEmailService(deps.email, ORIGIN),
      secret: deps.env.betterAuthSecret,
      google: {},
      github: {},
      trustedProxies: undefined,
    });
  } finally {
    process.env.NODE_ENV = previous;
  }
}

describe("get-session limit", () => {
  it("allows 300 reads a minute from one address, then answers 429", async () => {
    const auth = limitedAuth();
    const read = () =>
      auth.handler(new Request(`${ORIGIN}/api/auth/get-session`, { headers: { "x-forwarded-for": "192.0.2.77" } }));
    const statuses: number[] = [];
    for (let index = 0; index < GET_SESSION_LIMIT; index++) statuses.push((await read()).status);

    expect(new Set(statuses)).toEqual(new Set([200]));
    expect((await read()).status).toBe(429);
  });
});
