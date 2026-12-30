import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";

import { pushSubscription, user } from "#lib/server/db/tables/index.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const sendNotification = mock<(subscription: unknown, payload: string) => Promise<{ statusCode: number }>>();

await mock.module("web-push", () => ({ default: { sendNotification, setVapidDetails: mock() } }));

const { getUserPushSubscriptions, sendPushNotification, subscribeToPush, unsubscribeFromPush } =
  await import("#lib/domains/notifications/push.server.ts");

const database = temporaryDatabase();
const { db } = database;
const keys = { auth: "auth-key", p256dh: "p256dh-key" };

const rows = () => db.select().from(pushSubscription).all();
const endpoints = () =>
  rows()
    .map((row) => row.endpoint)
    .toSorted();

async function subscribe(...names: string[]): Promise<void> {
  for (const endpoint of names) await subscribeToPush(db, { ...keys, endpoint, userId: "user-1" });
}

const failure = (statusCode: number) => Object.assign(new Error("push failed"), { statusCode });

beforeEach(() => {
  db.delete(user).run();
  for (const id of ["user-1", "user-2"]) {
    db.insert(user)
      .values({ id, name: id, email: `${id}@example.com` })
      .run();
  }
  sendNotification.mockReset();
  sendNotification.mockResolvedValue({ statusCode: 201 });
});

afterAll(() => {
  database.remove();
});

describe("subscribeToPush", () => {
  it("stores one row for an endpoint and updates it on a second call", async () => {
    const input = { ...keys, endpoint: "https://push.example.com/a", userId: "user-1" };
    const first = await subscribeToPush(db, { ...input, userAgent: "Mozilla/5.0" });
    await subscribeToPush(db, { ...input, auth: "rotated", userAgent: "Mozilla/6.0" });

    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({ id: first.id, auth: "rotated", userAgent: "Mozilla/6.0" });
  });

  it("works without a user agent", async () => {
    const result = await subscribeToPush(db, { ...keys, endpoint: "https://push.example.com/a", userId: "user-1" });

    expect(rows()[0]).toMatchObject({ id: result.id, userAgent: null });
  });
});

describe("unsubscribeFromPush", () => {
  it("deletes only the given endpoint", async () => {
    await subscribe("ep1", "ep2");

    await unsubscribeFromPush(db, "ep1");

    expect(endpoints()).toEqual(["ep2"]);
  });
});

describe("getUserPushSubscriptions", () => {
  it("returns the subscriptions of that user only", async () => {
    await subscribe("ep1", "ep2");
    await subscribeToPush(db, { ...keys, endpoint: "other", userId: "user-2" });

    const result = await getUserPushSubscriptions(db, "user-1");

    expect(result.map((row) => row.endpoint).toSorted()).toEqual(["ep1", "ep2"]);
  });

  it("returns an empty list when there are none", async () => {
    expect(await getUserPushSubscriptions(db, "user-1")).toEqual([]);
  });
});

describe("sendPushNotification", () => {
  it("sends to every subscription", async () => {
    await subscribe("ep1", "ep2");

    const result = await sendPushNotification(db, "user-1", { body: "Hello!", title: "Test" });

    expect(result).toEqual({ sent: 2, total: 2 });
    expect(sendNotification).toHaveBeenCalledTimes(2);
  });

  it("serialises the payload as JSON", async () => {
    await subscribe("ep1");
    const payload = { data: { action: "open" }, icon: "/icon.png", title: "Title" };

    await sendPushNotification(db, "user-1", payload);

    expect(JSON.parse(sendNotification.mock.calls[0]?.[1] ?? "null")).toEqual(payload);
  });

  it("removes subscriptions that answer 410", async () => {
    await subscribe("ep1", "ep2");
    sendNotification.mockRejectedValue(failure(410));

    const result = await sendPushNotification(db, "user-1", { title: "Test" });

    expect(result).toEqual({ sent: 0, total: 2 });
    expect(rows()).toHaveLength(0);
  });

  it("removes subscriptions that answer 404", async () => {
    await subscribe("ep1");
    sendNotification.mockRejectedValue(failure(404));

    const result = await sendPushNotification(db, "user-1", { title: "Test" });

    expect(result.sent).toBe(0);
    expect(rows()).toHaveLength(0);
  });

  it("keeps subscriptions that fail for another reason", async () => {
    await subscribe("ep1");
    sendNotification.mockRejectedValue(failure(500));

    const result = await sendPushNotification(db, "user-1", { title: "Test" });

    expect(result.sent).toBe(0);
    expect(rows()).toHaveLength(1);
  });

  it("counts a mix of successful and failed sends", async () => {
    await subscribe("ep1", "ep2", "ep3");
    sendNotification.mockRejectedValueOnce(failure(410));

    const result = await sendPushNotification(db, "user-1", { title: "Test" });

    expect(result).toEqual({ sent: 2, total: 3 });
    expect(rows()).toHaveLength(2);
  });

  it("sends nothing when the user has no subscription", async () => {
    const result = await sendPushNotification(db, "user-1", { title: "Test" });

    expect(result).toEqual({ sent: 0, total: 0 });
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
