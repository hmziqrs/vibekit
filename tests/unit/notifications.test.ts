import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";

import { job, notification, notificationPreference, pushSubscription, user } from "#lib/server/db/tables/index.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const sendNotification = mock<(subscription: unknown, payload: string) => Promise<{ statusCode: number }>>();

await mock.module("web-push", () => ({ default: { sendNotification, setVapidDetails: mock() } }));

const { createBroadcast, createNotification, getNotificationPreferences, isEmailEnabled, setNotificationPreference } =
  await import("#lib/domains/notifications/notify.server.ts");
const { configureWebPush } = await import("#lib/server/push.ts");

const database = temporaryDatabase();
const { db } = database;
configureWebPush("public-key", "private-key", "mailto:ops@example.com");

const stored = () => db.select().from(notification).all();

function addUsers(ids: string[]): void {
  for (const id of ids) {
    db.insert(user)
      .values({ id, name: id, email: `${id}@example.com` })
      .run();
  }
}

function subscribe(userId: string): void {
  db.insert(pushSubscription)
    .values({ userId, endpoint: `https://push.example.com/${userId}`, auth: "a", p256dh: "p" })
    .run();
}

beforeEach(() => {
  db.delete(user).run();
  db.delete(job).run();
  sendNotification.mockReset();
  sendNotification.mockResolvedValue({ statusCode: 201 });
  addUsers(["user-1"]);
});

afterAll(() => {
  database.remove();
});

describe("createNotification", () => {
  it("inserts a notification when no preference turns it off", async () => {
    await createNotification(db, { body: "You have a new message", title: "New Message", userId: "user-1" });

    expect(stored()).toHaveLength(1);
    expect(stored()[0]).toMatchObject({ title: "New Message", body: "You have a new message", userId: "user-1" });
  });

  it("skips the insert and the integration job when in-app is disabled", async () => {
    await setNotificationPreference(db, { userId: "user-1", type: "general", channel: "in_app", enabled: false });

    await createNotification(db, { title: "Test", userId: "user-1" });

    expect(stored()).toHaveLength(0);
    expect(db.select().from(job).all()).toHaveLength(0);
  });

  it("defaults the type to info and leaves metadata empty", async () => {
    await createNotification(db, { title: "Test", userId: "user-1" });

    expect(stored()[0]).toMatchObject({ type: "info", metadata: null });
  });

  it("stringifies metadata when provided", async () => {
    await createNotification(db, { metadata: { key: "value" }, title: "Test", userId: "user-1" });

    expect(stored()[0]?.metadata).toBe('{"key":"value"}');
  });
});

describe("createBroadcast", () => {
  it("inserts one notification for every target user", async () => {
    addUsers(["user-2", "user-3"]);
    const getUserIds = mock((_target: string) => Promise.resolve(["user-1", "user-2", "user-3"]));

    const count = await createBroadcast(db, { body: "System update", target: "all", title: "News" }, getUserIds);

    expect(count).toBe(3);
    expect(getUserIds).toHaveBeenCalledWith("all");
    expect(
      stored()
        .map((row) => row.userId)
        .toSorted(),
    ).toEqual(["user-1", "user-2", "user-3"]);
  });

  it("inserts every row of a list longer than one batch", async () => {
    const ids = Array.from({ length: 150 }, (_, index) => `bulk-${index}`);
    addUsers(ids);

    const count = await createBroadcast(db, { target: "all", title: "Bulk" }, () => Promise.resolve(ids));

    expect(count).toBe(150);
    expect(stored()).toHaveLength(150);
  });

  it("asks for the admin list when the target is admins", async () => {
    addUsers(["admin-1", "admin-2"]);
    const getUserIds = mock((_target: string) => Promise.resolve(["admin-1", "admin-2"]));

    const count = await createBroadcast(db, { target: "admins", title: "Admin Notice" }, getUserIds);

    expect(getUserIds).toHaveBeenCalledWith("admins");
    expect(count).toBe(2);
    expect(stored()).toHaveLength(2);
  });

  it("returns 0 and writes nothing when there are no target users", async () => {
    const count = await createBroadcast(db, { target: "all", title: "Empty" }, () => Promise.resolve([]));

    expect(count).toBe(0);
    expect(stored()).toHaveLength(0);
  });
});

describe("notification preferences", () => {
  it("replaces the stored choice for the same type and channel", async () => {
    await setNotificationPreference(db, { channel: "email", enabled: false, type: "billing", userId: "user-1" });
    await setNotificationPreference(db, { channel: "email", enabled: true, type: "billing", userId: "user-1" });

    expect(db.select().from(notificationPreference).all()).toHaveLength(1);
    expect(await isEmailEnabled(db, "user-1", "billing")).toBe(true);
  });

  it("returns the preferences of one user", async () => {
    addUsers(["user-2"]);
    await setNotificationPreference(db, { channel: "in_app", enabled: true, type: "general", userId: "user-1" });
    await setNotificationPreference(db, { channel: "email", enabled: false, type: "billing", userId: "user-1" });
    await setNotificationPreference(db, { channel: "email", enabled: false, type: "billing", userId: "user-2" });

    const preferences = await getNotificationPreferences(db, "user-1");

    expect(preferences).toHaveLength(2);
    expect(preferences).toContainEqual({ channel: "email", enabled: false, type: "billing" });
  });

  it("returns an empty list when there are none", async () => {
    expect(await getNotificationPreferences(db, "user-1")).toEqual([]);
  });
});

describe("push notification delivery", () => {
  it("sends a push with the title, body and link", async () => {
    subscribe("user-1");

    await createNotification(db, { body: "Test push", link: "/test", title: "Push Test", userId: "user-1" });
    await Bun.sleep(0);

    expect(sendNotification).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(sendNotification.mock.calls[0]?.[1] ?? "null") as unknown;
    expect(payload).toEqual({ title: "Push Test", body: "Test push", data: { link: "/test" } });
  });

  it("sends no push when the push channel is disabled", async () => {
    subscribe("user-1");
    await setNotificationPreference(db, { userId: "user-1", type: "general", channel: "push", enabled: false });

    await createNotification(db, { title: "No Push", userId: "user-1" });
    await Bun.sleep(0);

    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("treats push as enabled when no preference is stored", async () => {
    subscribe("user-1");

    await createNotification(db, { title: "Default Push", userId: "user-1" });
    await Bun.sleep(0);

    expect(sendNotification).toHaveBeenCalledTimes(1);
  });
});
