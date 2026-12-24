import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { writeAuditLog } from "#lib/server/audit.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { auditLog, user } from "#lib/server/db/tables/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

function setup(): Db {
  const db = createTestDb();
  db.insert(user).values({ id: "user-1", name: "A", email: "a@example.com" }).run();
  return db;
}

const stored = (db: Db, entityId: string) => db.select().from(auditLog).where(eq(auditLog.entityId, entityId)).all();

describe("writeAuditLog", () => {
  it("stores every field of the entry", async () => {
    const db = setup();
    await writeAuditLog(db, { action: "user.login", entityId: "e1", entityType: "user", userId: "user-1" });
    expect(stored(db, "e1")).toMatchObject([
      { action: "user.login", entityId: "e1", entityType: "user", userId: "user-1", metadata: null },
    ]);
  });

  it("stores metadata as JSON", async () => {
    const db = setup();
    const metadata = { changes: { name: { from: "Old", to: "New" } }, nested: { deep: { value: true } } };
    await writeAuditLog(db, {
      action: "item.update",
      entityId: "e2",
      entityType: "item",
      metadata,
      userId: "user-1",
    });
    expect(JSON.parse(stored(db, "e2")[0]?.metadata ?? "")).toEqual(metadata);
  });

  it("stores each action as given, with or without a user", async () => {
    const db = setup();
    const actions = ["blog.create", "blog.publish", "admin.user.ban", "api.key.rotate", "auth.login"];
    for (const action of actions) {
      await writeAuditLog(db, { action, entityId: "e3", entityType: "test", userId: null });
    }
    expect(stored(db, "e3").map((row) => row.action)).toEqual(actions);
  });
});
