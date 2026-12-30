import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";

import { notification, user } from "#lib/server/db/tables/index.ts";
import {
  createBroadcast,
  createNotification,
  setNotificationPreference,
} from "#lib/domains/notifications/notify.server.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const database = temporaryDatabase();
const { db } = database;

const stored = () => db.select().from(notification).all();
const recipients = () =>
  stored()
    .map((row) => row.userId)
    .toSorted();
const listOf = (ids: string[]) => () => Promise.resolve(ids);

async function muteBroadcasts(userId: string): Promise<void> {
  await setNotificationPreference(db, { userId, type: "broadcast", channel: "in_app", enabled: false });
}

beforeEach(() => {
  db.delete(user).run();
  for (const id of ["user-1", "user-2", "user-3", "admin-1", "admin-2"]) {
    db.insert(user)
      .values({ id, name: id, email: `${id}@example.com` })
      .run();
  }
});

afterAll(() => {
  database.remove();
});

describe("createNotification", () => {
  it("inserts a notification when the preference is left at its default", async () => {
    await createNotification(db, { title: "Test notification", type: "info", userId: "user-1" });

    expect(stored()).toHaveLength(1);
  });

  it("skips the insert when the in-app preference is off", async () => {
    await setNotificationPreference(db, { userId: "user-1", type: "general", channel: "in_app", enabled: false });

    await createNotification(db, { title: "Test notification", type: "info", userId: "user-1" });

    expect(stored()).toHaveLength(0);
  });

  it("fills the defaults for optional fields", async () => {
    await createNotification(db, { title: "Simple notification", userId: "user-1" });

    expect(stored()[0]).toMatchObject({ type: "info", body: null, link: null, entityId: null });
  });

  it("stores every provided field", async () => {
    await createNotification(db, {
      body: "Notification body",
      entityId: "entity-1",
      entityType: "blog_post",
      link: "/blog/post",
      metadata: { key: "value" },
      title: "Rich notification",
      type: "success",
      userId: "user-1",
    });

    expect(stored()[0]).toMatchObject({
      title: "Rich notification",
      type: "success",
      body: "Notification body",
      entityId: "entity-1",
      link: "/blog/post",
      metadata: JSON.stringify({ key: "value" }),
    });
  });
});

describe("createBroadcast", () => {
  it("leaves out users who turned broadcasts off", async () => {
    await muteBroadcasts("user-2");
    const getUserIds = mock((_target: string) => Promise.resolve(["user-1", "user-2", "user-3"]));

    const count = await createBroadcast(db, { title: "Broadcast", target: "all" }, getUserIds);

    expect(count).toBe(2);
    expect(getUserIds).toHaveBeenCalledWith("all");
    expect(recipients()).toEqual(["user-1", "user-3"]);
  });

  it("sends to the admin list when the target is admins", async () => {
    const getUserIds = mock((_target: string) => Promise.resolve(["admin-1", "admin-2"]));

    const count = await createBroadcast(db, { title: "Admin broadcast", target: "admins" }, getUserIds);

    expect(count).toBe(2);
    expect(getUserIds).toHaveBeenCalledWith("admins");
    expect(recipients()).toEqual(["admin-1", "admin-2"]);
  });

  it("sends to a user with no stored preference", async () => {
    expect(await createBroadcast(db, { title: "Broadcast", target: "all" }, listOf(["user-1"]))).toBe(1);
  });

  it("returns 0 and writes nothing when every user turned broadcasts off", async () => {
    await muteBroadcasts("user-1");
    await muteBroadcasts("user-2");

    const count = await createBroadcast(db, { title: "Broadcast", target: "all" }, listOf(["user-1", "user-2"]));

    expect(count).toBe(0);
    expect(stored()).toHaveLength(0);
  });

  it("marks every row as a broadcast with its content", async () => {
    await createBroadcast(
      db,
      { body: "Body text", target: "all", title: "Broadcast", type: "warning" },
      listOf(["user-1"]),
    );

    expect(stored()[0]).toMatchObject({
      entityType: "broadcast",
      title: "Broadcast",
      body: "Body text",
      type: "warning",
    });
  });

  it("returns 0 for an empty user list", async () => {
    expect(await createBroadcast(db, { title: "Empty", target: "all" }, listOf([]))).toBe(0);
    expect(stored()).toHaveLength(0);
  });
});
