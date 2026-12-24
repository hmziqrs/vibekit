import { createUser, deps, ORIGIN, postJson, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

import { featureFlag } from "#lib/server/db/tables/index.ts";

const userId = createUser();
const headers = { cookie: sessionCookie(userId), origin: ORIGIN };

function flag(key: string, values: Partial<typeof featureFlag.$inferInsert> = {}) {
  deps.db
    .insert(featureFlag)
    .values({ key, name: key, enabled: true, rolloutPercentage: 100, ...values })
    .run();
}

async function evaluate(key: string, context?: Record<string, string>): Promise<unknown> {
  const response = await postJson(`/api/feature-flags/evaluate/${key}`, context ? { context } : {}, headers);
  return response.json();
}

describe("feature flag evaluation", () => {
  it("b:B30 rolls out by the session user, not by client input", async () => {
    flag("half", { rolloutPercentage: 50 });
    const answers = new Set<string>();
    for (const claimed of [undefined, "a", "b", "c", "d", "e", "f", "g", "h"]) {
      answers.add(JSON.stringify(await evaluate("half", claimed ? { userId: claimed } : undefined)));
    }
    expect(answers.size).toBe(1);
  });

  it("b:B30 takes the environment from the server", async () => {
    flag("prod-only", { environment: "production" });
    expect(await evaluate("prod-only")).toEqual({ enabled: false, key: "prod-only" });
    expect(await evaluate("prod-only", { environment: "production" })).toEqual({ enabled: false, key: "prod-only" });
  });

  it("b:B30 answers false for a dependency cycle", async () => {
    flag("ring-a", { dependencies: ["ring-b"] });
    flag("ring-b", { dependencies: ["ring-a"] });
    const response = await postJson("/api/feature-flags/evaluate", { keys: ["ring-a", "ring-b"] }, headers);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ "ring-a": false, "ring-b": false });
  });
});
