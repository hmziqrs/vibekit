import { createUser, errorOf, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

const cookie = sessionCookie(createUser({ role: "admin", twoFactorEnabled: true }));

function call(method: string, path: string, body?: unknown) {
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

async function createTwice(path: string, body: unknown) {
  const first = await call("POST", path, body);
  const second = await call("POST", path, body);
  return { first: first.status, second: second.status, error: await errorOf(second) };
}

describe("duplicate keys", () => {
  it("c:B07b answers 409 for a duplicate feature flag key", async () => {
    const result = await createTwice("/api/admin/feature-flags", { key: "twice", name: "Twice" });
    expect(result).toMatchObject({ first: 201, second: 409, error: { code: "conflict" } });
  });

  it("c:B07b answers 409 for a duplicate experiment key", async () => {
    const body = { key: "twice", name: "Twice", targetMetric: "signup", variants };
    const result = await createTwice("/api/admin/experiments", body);
    expect(result).toMatchObject({ first: 201, second: 409, error: { code: "conflict" } });
  });
});

describe("deleting an unknown key", () => {
  it("c:B34 answers 404 for a feature flag", async () => {
    expect((await call("DELETE", "/api/admin/feature-flags/never-made")).status).toBe(404);
  });

  it("c:B34 answers 404 for an experiment", async () => {
    expect((await call("DELETE", "/api/admin/experiments/never-made")).status).toBe(404);
  });
});
