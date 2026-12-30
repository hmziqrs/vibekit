import { afterAll, describe, expect, it, mock } from "bun:test";

import { pushSubscription, user } from "#lib/server/db/tables/index.ts";
import { pushSubscribeSchema } from "#lib/domains/notifications/contract.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const setVapidDetails = mock<(subject: string, publicKey: string, privateKey: string) => void>();

await mock.module("web-push", () => ({ default: { sendNotification: mock(), setVapidDetails } }));

const { configureWebPush, isWebPushConfigured } = await import("#lib/server/push.ts");
const { subscribeToPush, unsubscribeFromPush } = await import("#lib/domains/notifications/push.server.ts");

const database = temporaryDatabase();
const { db } = database;
db.insert(user).values({ id: "user-1", name: "Ada", email: "ada@example.com" }).run();

const rows = () => db.select().from(pushSubscription).all();
const endpoint = "https://push.example.com/sub/123";
const subscription = { auth: "auth-key", p256dh: "p256dh-key" };
const accepts = (input: Record<string, unknown>) =>
  pushSubscribeSchema.safeParse({ endpoint, ...subscription, ...input }).success;

afterAll(() => {
  database.remove();
});

describe("configureWebPush", () => {
  it("passes the VAPID details to the library", () => {
    expect(isWebPushConfigured()).toBe(false);

    configureWebPush("public-key", "private-key", "mailto:test@example.com");

    expect(setVapidDetails).toHaveBeenCalledWith("mailto:test@example.com", "public-key", "private-key");
    expect(isWebPushConfigured()).toBe(true);
  });
});

describe("push subscriptions", () => {
  it("upserts one row per endpoint", async () => {
    const input = { ...subscription, endpoint, userId: "user-1" };
    await subscribeToPush(db, input);
    await subscribeToPush(db, input);

    expect(rows()).toHaveLength(1);
  });

  it("stores the user agent when provided", async () => {
    await subscribeToPush(db, { ...subscription, endpoint, userAgent: "Mozilla/5.0", userId: "user-1" });

    expect(rows()[0]?.userAgent).toBe("Mozilla/5.0");
  });

  it("deletes a subscription by endpoint", async () => {
    await unsubscribeFromPush(db, endpoint);

    expect(rows()).toHaveLength(0);
  });
});

describe("push subscription validation", () => {
  it("requires the endpoint to be a URL", () => {
    expect(accepts({})).toBe(true);
    expect(accepts({ endpoint: "not a url" })).toBe(false);
  });

  it("requires a p256dh key", () => {
    expect(accepts({ p256dh: "" })).toBe(false);
  });

  it("requires an auth key", () => {
    expect(accepts({ auth: "" })).toBe(false);
  });
});
