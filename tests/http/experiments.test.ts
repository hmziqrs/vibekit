import { createUser, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

const admin = sessionCookie(createUser({ role: "admin", twoFactorEnabled: true }));
const user = sessionCookie(createUser());
const root = "/api/admin/experiments";

function call(cookie: string, method: string, path: string, body?: unknown) {
  return send(path, {
    method,
    headers: { cookie, origin: ORIGIN, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const variants = [
  { name: "Control", isControl: true, trafficPercentage: 50 },
  { name: "B", trafficPercentage: 50 },
];

describe("experiments", () => {
  it("runs from creation to results", async () => {
    const created = await call(admin, "POST", root, { key: "cta", name: "CTA", targetMetric: "signup", variants });
    expect(created.status).toBe(201);
    expect((await call(user, "POST", "/api/experiments/cta/assign", {})).status).toBe(404);
    expect((await call(admin, "PATCH", `${root}/cta`, { status: "running" })).status).toBe(200);

    const assigned = await call(user, "POST", "/api/experiments/cta/assign", {});
    expect(await assigned.json()).toMatchObject({ experiment: { key: "cta" }, variant: { payload: {} } });
    const event = { eventName: "signup", eventType: "exposure" };
    expect(await (await call(user, "POST", "/api/experiments/cta/event", event)).json()).toEqual({ recorded: true });

    const detail = (await (await call(admin, "GET", `${root}/cta`)).json()) as { variants: unknown[] };
    expect(detail.variants).toHaveLength(2);
    expect((await (await call(admin, "GET", `${root}/cta/variants`)).json()) as object).toHaveProperty("variants");
    const { results } = (await (await call(admin, "GET", `${root}/cta/results`)).json()) as {
      results: { exposureCount: number }[];
    };
    expect(results.reduce((sum, result) => sum + result.exposureCount, 0)).toBe(1);
    const { experiments } = (await (await call(admin, "GET", `${root}?status=running`)).json()) as {
      experiments: unknown[];
    };
    expect(experiments).toHaveLength(1);
    expect(await (await call(admin, "DELETE", `${root}/cta`)).json()).toEqual({ deleted: true, key: "cta" });
  });
});
