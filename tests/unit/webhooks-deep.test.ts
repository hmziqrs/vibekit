import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";
import { eq } from "drizzle-orm";

import { job, user, webhookDelivery, webhookEndpoint } from "#lib/server/db/tables/index.ts";
import type { SafeFetchInit } from "#lib/server/http/safe-fetch.server.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const safeFetch = mock<(url: string, init: SafeFetchInit) => Promise<Response>>();

await mock.module("#lib/server/http/safe-fetch.server.ts", () => ({ safeFetch }));

const {
  createWebhookEndpoint,
  deleteWebhookEndpoint,
  deliverWebhook,
  dispatchWebhooksForEvent,
  generateSecret,
  getWebhookEndpoint,
  hmacSign,
  listAllDeliveries,
  listWebhookDeliveries,
  listWebhookEndpoints,
  retryWebhookDelivery,
  sendTestWebhook,
  updateWebhookEndpoint,
} = await import("#lib/domains/webhooks/delivery.server.ts");

const database = temporaryDatabase();
const { db } = database;

const url = "https://example.com/hook";
const item = { itemId: "123" };
const add = (userId = "user-1", events = ["item.created"]) => createWebhookEndpoint(db, userId, { events, url });
const deliveries = () => db.select().from(webhookDelivery).all();
const stored = (id: string) => db.select().from(webhookEndpoint).where(eq(webhookEndpoint.id, id)).get();
const respond = (status: number) =>
  safeFetch.mockImplementation(() => Promise.resolve(new Response("body", { status })));

beforeEach(() => {
  db.delete(user).run();
  db.delete(job).run();
  for (const id of ["user-1", "user-2"]) {
    db.insert(user)
      .values({ id, name: id, email: `${id}@example.com` })
      .run();
  }
  safeFetch.mockReset();
  respond(200);
});

afterAll(() => {
  database.remove();
});

describe("webhook endpoints", () => {
  it("creates an endpoint with a generated secret", async () => {
    const result = await add();

    expect(result.url).toBe(url);
    expect(result.secret).toMatch(/^whsec_/);
    expect(stored(result.id)).toMatchObject({ active: true, secret: result.secret, userId: "user-1" });
  });

  it("stores the optional description", async () => {
    const { id } = await createWebhookEndpoint(db, "user-1", { description: "My webhook", events: ["*"], url });

    expect(stored(id)?.description).toBe("My webhook");
  });

  it("lists the endpoints of one user without their secrets", async () => {
    await add();
    await add();
    await add("user-2");

    const result = await listWebhookEndpoints(db, "user-1");

    expect(result).toHaveLength(2);
    expect(Object.keys(result[0] ?? {})).not.toContain("secret");
  });

  it("updates and returns the endpoint id", async () => {
    const { id } = await add();

    expect(await updateWebhookEndpoint(db, id, "user-1", { url: "https://new.example.com/hook" })).toEqual({ id });
    expect(stored(id)?.url).toBe("https://new.example.com/hook");
  });

  it("answers null and changes nothing for another user's endpoint", async () => {
    const { id } = await add();

    expect(await updateWebhookEndpoint(db, id, "user-2", { url: "https://new.url" })).toBeNull();
    expect(stored(id)?.url).toBe(url);
  });

  it("deletes only the owner's endpoint", async () => {
    const { id } = await add();

    await deleteWebhookEndpoint(db, id, "user-2");
    expect(stored(id)).toBeDefined();
    await deleteWebhookEndpoint(db, id, "user-1");
    expect(stored(id)).toBeUndefined();
  });

  it("returns an endpoint to its owner", async () => {
    const { id } = await add();

    expect(await getWebhookEndpoint(db, id, "user-1")).toMatchObject({ id });
  });

  it("returns null when the endpoint does not exist", async () => {
    expect(await getWebhookEndpoint(db, "missing", "user-1")).toBeNull();
  });
});

describe("deliverWebhook", () => {
  async function deliver() {
    const endpoint = await add();
    return deliverWebhook(db, endpoint, "item.created", item);
  }

  it("succeeds on a 2xx response", async () => {
    const result = await deliver();

    expect(result.status).toBe("success");
    expect(deliveries()[0]).toMatchObject({ id: result.id, status: "success", statusCode: 200, nextRetryAt: null });
  });

  it("posts signed JSON with the delivery headers", async () => {
    const result = await deliver();
    const [target, init] = safeFetch.mock.calls[0] ?? [];

    expect(target).toBe(url);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({ "Content-Type": "application/json", "X-Webhook-ID": result.id });
    expect(init?.headers?.["X-Webhook-Signature"]).toMatch(/^sha256=[0-9a-f]{64}$/);
  });

  it("schedules a retry on a non-2xx response", async () => {
    respond(500);

    expect((await deliver()).status).toBe("retrying");
    expect(deliveries()[0]?.nextRetryAt).toBeInstanceOf(Date);
  });

  it("schedules a retry on a network error", async () => {
    safeFetch.mockImplementation(() => Promise.reject(new Error("Network error")));

    expect((await deliver()).status).toBe("retrying");
  });

  it("records the delivery with its payload", async () => {
    await deliver();

    expect(deliveries()).toHaveLength(1);
    expect(deliveries()[0]).toMatchObject({ eventType: "item.created", attemptCount: 1 });
  });
});

describe("dispatchWebhooksForEvent", () => {
  const event = { eventType: "item.created", data: item };

  it("queues one job for each matching endpoint", async () => {
    const match = await add();
    await add("user-1", ["item.updated"]);

    expect(await dispatchWebhooksForEvent(db, event)).toBe(1);
    expect(db.select().from(job).all()[0]?.payload["endpointId"]).toBe(match.id);
  });

  it("matches wildcard subscriptions", async () => {
    await add("user-1", ["*"]);
    await add("user-1", ["item.updated"]);

    expect(await dispatchWebhooksForEvent(db, event)).toBe(1);
  });
});

describe("retryWebhookDelivery", () => {
  async function failOnce() {
    const endpoint = await add();
    respond(500);
    return deliverWebhook(db, endpoint, "item.created", item);
  }

  it("retries a delivery that has not succeeded", async () => {
    const { id } = await failOnce();
    respond(200);

    expect((await retryWebhookDelivery(db, id))?.status).toBe("success");
    expect(deliveries()[0]?.attemptCount).toBe(2);
  });

  it("returns null for a successful delivery", async () => {
    const endpoint = await add();
    const { id } = await deliverWebhook(db, endpoint, "item.created", item);

    expect(await retryWebhookDelivery(db, id)).toBeNull();
    expect(safeFetch).toHaveBeenCalledTimes(1);
  });

  it("returns null when the delivery does not exist", async () => {
    expect(await retryWebhookDelivery(db, "missing")).toBeNull();
  });
});

describe("delivery lists", () => {
  it("lists the deliveries of one endpoint", async () => {
    const first = await add();
    const second = await add();
    await deliverWebhook(db, first, "item.created", item);
    await deliverWebhook(db, first, "item.created", item);
    await deliverWebhook(db, second, "item.created", item);

    expect(await listWebhookDeliveries(db, first.id)).toHaveLength(2);
  });

  it("filters all deliveries by status", async () => {
    const endpoint = await add();
    await deliverWebhook(db, endpoint, "item.created", item);
    respond(500);
    await deliverWebhook(db, endpoint, "item.created", item);

    expect(await listAllDeliveries(db, { status: "success" })).toHaveLength(1);
  });
});

describe("sendTestWebhook", () => {
  it("sends a webhook.test event", async () => {
    const endpoint = await add();

    expect((await sendTestWebhook(db, endpoint)).status).toBe("success");
    expect(deliveries()[0]?.eventType).toBe("webhook.test");
  });
});

describe("signing", () => {
  it("produces a consistent signature", async () => {
    const first = await hmacSign("test-payload", "whsec_testsecret", 12_345);

    expect(await hmacSign("test-payload", "whsec_testsecret", 12_345)).toBe(first);
  });

  it("produces different signatures for different payloads", async () => {
    const first = await hmacSign("payload-1", "whsec_testsecret", 12_345);

    expect(await hmacSign("payload-2", "whsec_testsecret", 12_345)).not.toBe(first);
  });

  it("generates unique prefixed secrets", () => {
    const [first, second] = [generateSecret(), generateSecret()];

    expect(first).toMatch(/^whsec_/);
    expect(second).toMatch(/^whsec_/);
    expect(first).not.toBe(second);
  });
});
