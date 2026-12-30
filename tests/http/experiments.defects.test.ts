import { createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

import { createExperiment } from "#lib/domains/experiments/ab-testing.server.ts";
import { abEvent } from "#lib/server/db/tables/index.ts";
import { createExperimentSchema } from "#lib/domains/experiments/contract.ts";

const admin = sessionCookie(createUser({ role: "admin", twoFactorEnabled: true }));
const userId = createUser();
const user = sessionCookie(userId);

function call(cookie: string, method: string, path: string, body?: unknown) {
  return send(path, {
    method,
    headers: { cookie, origin: ORIGIN, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const split = (first: number, second: number, control = true) => [
  { name: "A", isControl: control, trafficPercentage: first },
  { name: "B", trafficPercentage: second },
];
const input = (variants: ReturnType<typeof split>) => ({ key: "split", name: "Split", targetMetric: "x", variants });

describe("variant split", () => {
  it("c:B35 rejects a split that does not sum to 100 or has no single control", async () => {
    const twoControls = split(50, 50).map((variant) => ({ ...variant, isControl: true }));
    for (const variants of [split(90, 90), split(10, 20), split(50, 50, false), twoControls]) {
      expect(createExperimentSchema.safeParse(input(variants)).success).toBe(false);
      expect((await call(admin, "POST", "/api/admin/experiments", input(variants))).status).toBe(400);
      expect(() => createExperiment(deps.db, input(variants))).toThrow();
    }
    expect(createExperimentSchema.safeParse(input(split(70, 30))).success).toBe(true);
  });
});

describe("experiment trust", () => {
  it("b:B30 stores the session user on events", async () => {
    await call(admin, "POST", "/api/admin/experiments", { ...input(split(50, 50)), key: "trust" });
    await call(admin, "PATCH", "/api/admin/experiments/trust", { status: "running" });
    await call(user, "POST", "/api/experiments/trust/event", {
      eventName: "signup",
      eventType: "conversion",
      userId: "someone-else",
    });
    expect(deps.db.select({ userId: abEvent.userId }).from(abEvent).all()).toEqual([{ userId }]);
  });

  it("b:B30 keeps results from users who are not admins", async () => {
    expect((await call(user, "GET", "/api/experiments/trust/results")).status).toBe(403);
    expect((await call(admin, "GET", "/api/experiments/trust/results")).status).toBe(200);
  });
});
