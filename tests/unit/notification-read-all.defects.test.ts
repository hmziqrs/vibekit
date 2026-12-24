import { createUser, deps } from "#root/tests/http/gateway-harness.ts";
import { call, person } from "#root/tests/http/orgs-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { notification } from "#lib/server/db/tables/index.ts";

function notify(userId: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => {
    const id = Bun.randomUUIDv7();
    deps.db
      .insert(notification)
      .values({ id, userId, title: `Note ${index}`, type: "info", createdAt: new Date(1000 + index) })
      .run();
    return id;
  });
}

const readOf = (userId: string) =>
  deps.db
    .select()
    .from(notification)
    .where(eq(notification.userId, userId))
    .all()
    .filter((row) => row.readAt)
    .map((row) => row.id)
    .toSorted();

describe("read-all with the shown notifications", () => {
  it("marks those and no older or newer one", async () => {
    const who = person();
    const [, shown] = notify(who.id, 3);

    await call(who, "PATCH", "/api/notifications/read-all", { ids: [shown] });

    expect(readOf(who.id)).toEqual([shown ?? ""]);
  });

  it("marks nothing when nothing was shown", async () => {
    const who = person();
    notify(who.id, 2);

    await call(who, "PATCH", "/api/notifications/read-all", { ids: [] });

    expect(readOf(who.id)).toEqual([]);
  });

  it("never marks the notification of another user", async () => {
    const who = person();
    const stranger = createUser();
    const ids = notify(stranger, 1);

    await call(who, "PATCH", "/api/notifications/read-all", { ids });

    expect(readOf(stranger)).toEqual([]);
  });
});
