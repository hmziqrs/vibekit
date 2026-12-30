import { createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { jobs } from "#lib/domains/webhooks/jobs.server.ts";
import { API_KEY_SCOPES } from "#lib/domains/api-keys/contract.ts";
import { webhookDelivery, webhookEndpoint } from "#lib/server/db/tables/index.ts";
import { processRetryableDeliveries } from "#lib/domains/webhooks/delivery.server.ts";

const owner = createUser();
const PAST = () => new Date(Date.now() - 1000);
const FUTURE = () => new Date(Date.now() + 3_600_000);

function addDelivery(status: "retrying" | "success" | "failed", nextRetryAt: Date): string {
  const endpointId = Bun.randomUUIDv7();
  deps.db
    .insert(webhookEndpoint)
    .values({ id: endpointId, userId: owner, url: "https://127.0.0.1/hook", events: ["*"], secret: "s" })
    .run();
  const id = Bun.randomUUIDv7();
  deps.db
    .insert(webhookDelivery)
    .values({ id, endpointId, eventType: "item.created", payload: {}, status, nextRetryAt, attemptCount: 1 })
    .run();
  return id;
}

const attempts = (id: string) =>
  deps.db.select().from(webhookDelivery).where(eq(webhookDelivery.id, id)).get()?.attemptCount;

const retryDue = (userId: string) =>
  send("/api/admin/retry-webhooks", {
    method: "POST",
    headers: { cookie: sessionCookie(userId), origin: ORIGIN, "content-length": "0" },
  });

beforeEach(() => {
  deps.db.delete(webhookEndpoint).run();
});

describe("webhook retry processor", () => {
  it("retries a due delivery", async () => {
    const id = addDelivery("retrying", PAST());

    await processRetryableDeliveries(deps.db);

    expect(attempts(id)).toBe(2);
  });

  it("leaves deliveries that are not due or not retrying", async () => {
    const later = addDelivery("retrying", FUTURE());
    const done = addDelivery("success", PAST());
    const dead = addDelivery("failed", PAST());

    await processRetryableDeliveries(deps.db);

    expect([later, done, dead].map(attempts)).toEqual([1, 1, 1]);
  });

  it("runs on request from an admin and on a schedule", async () => {
    const id = addDelivery("retrying", PAST());

    const response = await retryDue(createUser({ role: "admin", twoFactorEnabled: true }));

    expect(response.status).toBe(200);
    expect(attempts(id)).toBe(2);
    expect(jobs.schedules?.map((schedule) => schedule.name)).toContain("webhook.retry-due");
  });

  it("refuses callers who are not admins", async () => {
    const id = addDelivery("retrying", PAST());

    expect((await retryDue(createUser())).status).toBe(403);
    const anonymous = await send("/api/admin/retry-webhooks", {
      method: "POST",
      headers: { origin: ORIGIN, "content-length": "0" },
    });
    expect(anonymous.status).toBe(401);
    expect(attempts(id)).toBe(1);
  });
});

describe("automation manifest scope names", () => {
  const scopes = async () => {
    const manifest = (await (await send("/api/automation/manifest")).json()) as { auth: { scopes: string[] } };
    return manifest.auth.scopes;
  };

  it("uses the API key scope names", async () => {
    const listed = await scopes();

    expect(listed).toEqual([...API_KEY_SCOPES]);
    for (const scope of ["read:blog", "write:blog", "read:items", "write:items", "read:organizations", "admin"]) {
      expect(listed).toContain(scope);
    }
  });

  it("has no dotted scope names", async () => {
    expect((await scopes()).filter((scope) => scope.includes("."))).toEqual([]);
  });
});
