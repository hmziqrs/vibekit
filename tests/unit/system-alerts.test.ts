import { afterAll, beforeEach, describe, expect, it } from "bun:test";

import { notification, user } from "#lib/server/db/tables/index.ts";
import {
  createBroadcast,
  createNotification,
  getNotificationPreferences,
} from "#lib/domains/notifications/notify.server.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const database = temporaryDatabase();
const { db } = database;

const stored = () => db.select().from(notification).all();

function addUsers(ids: string[]): string[] {
  for (const id of ids) {
    db.insert(user)
      .values({ id, name: id, email: `${id}@example.com` })
      .run();
  }
  return ids;
}

beforeEach(() => {
  db.delete(user).run();
  addUsers(["user-1"]);
});

afterAll(() => {
  database.remove();
});

describe("notification preference logic", () => {
  it("has no stored preference for a new user", async () => {
    expect(await getNotificationPreferences(db, "user-1")).toStrictEqual([]);
  });
});

describe("createNotification", () => {
  it("inserts a notification when the preference is left at its default", async () => {
    await createNotification(db, { title: "Test notification", type: "info", userId: "user-1" });

    expect(stored()).toHaveLength(1);
  });

  it("keeps a link to a page on this site", async () => {
    await createNotification(db, { link: "/app/items/123", title: "Item updated", userId: "user-1" });

    expect(stored()[0]?.link).toBe("/app/items/123");
  });

  it("stores the entity association", async () => {
    await createNotification(db, {
      entityId: "org-123",
      entityType: "organization",
      title: "Role changed",
      userId: "user-1",
    });

    expect(stored()[0]).toMatchObject({ entityId: "org-123", entityType: "organization" });
  });

  it("stores metadata as JSON", async () => {
    const metadata = { action: "role_change", newRole: "admin" };

    await createNotification(db, { metadata, title: "Promoted", userId: "user-1" });

    expect(JSON.parse(stored()[0]?.metadata ?? "null")).toEqual(metadata);
  });
});

describe("createBroadcast", () => {
  it("creates a notification for each user", async () => {
    const ids = [...addUsers(["user-2", "user-3"]), "user-1"];

    const count = await createBroadcast(db, { target: "all", title: "System maintenance" }, () => Promise.resolve(ids));

    expect(count).toBe(3);
    expect(stored()).toHaveLength(3);
  });

  it("creates notifications for the admin users only", async () => {
    const ids = addUsers(["admin-1", "admin-2"]);

    const count = await createBroadcast(db, { target: "admins", title: "Admin alert", type: "warning" }, () =>
      Promise.resolve(ids),
    );

    expect(count).toBe(2);
    expect(
      stored()
        .map((row) => row.userId)
        .toSorted(),
    ).toEqual(ids);
  });

  it("handles an empty user list", async () => {
    const count = await createBroadcast(db, { target: "all", title: "Empty broadcast" }, () => Promise.resolve([]));

    expect(count).toBe(0);
  });

  it("writes a list that spans several batches", async () => {
    const ids = addUsers(Array.from({ length: 250 }, (_, index) => `bulk-${index}`));

    const count = await createBroadcast(db, { target: "all", title: "Large broadcast" }, () => Promise.resolve(ids));

    expect(count).toBe(250);
    expect(stored()).toHaveLength(250);
  });

  it("stores the body and link", async () => {
    await createBroadcast(
      db,
      { body: "Details about the alert", link: "/app/settings", target: "all", title: "Check settings" },
      () => Promise.resolve(["user-1"]),
    );

    expect(stored()[0]).toMatchObject({ body: "Details about the alert", link: "/app/settings" });
  });
});

describe("notification types", () => {
  it("stores each of the four types", async () => {
    const types = ["error", "info", "success", "warning"] as const;
    for (const type of types) await createNotification(db, { title: type, type, userId: "user-1" });

    expect(
      stored()
        .map((row) => row.type)
        .toSorted(),
    ).toEqual([...types]);
  });
});

describe("notification link", () => {
  it.each([
    ["keeps an explicit link", { link: "/custom/path", entityType: "blog_post", entityId: "123" }, "/custom/path"],
    ["builds none from an entity", { entityType: "organization", entityId: "456" }, null],
    ["builds none from an entity with an underscore", { entityType: "blog_post", entityId: "789" }, null],
    ["has none without link or entity", {}, null],
    ["has none with only an entity id", { entityId: "123" }, null],
    ["has none with only an entity type", { entityType: "comment" }, null],
    ["drops a link that leaves the site", { link: "https://evil.example.com/x" }, null],
  ])("%s", async (_label, input, expected) => {
    await createNotification(db, { ...input, title: "Linked", userId: "user-1" });

    expect(stored()[0]?.link ?? null).toBe(expected);
  });
});
