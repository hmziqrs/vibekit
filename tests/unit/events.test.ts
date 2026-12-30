import { afterAll, describe, expect, it, spyOn } from "bun:test";
import { eq, sql } from "drizzle-orm";

import { auditLog, job, user, webhookEndpoint } from "#lib/server/db/tables/index.ts";
import { emitEvent } from "#lib/domains/webhooks/events.server.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const temporary = temporaryDatabase();
afterAll(temporary.remove);
const { db } = temporary;

db.insert(user).values({ id: "author", name: "A", email: "a@example.test" }).run();
db.insert(webhookEndpoint)
  .values({ id: "hook", userId: "author", events: ["*"], url: "https://example.test/hook", secret: "whsec_test" })
  .run();

const auditOf = (entityId: string) => db.select().from(auditLog).where(eq(auditLog.entityId, entityId)).all();
const event = (action: string, entityId: string) => ({ action, entityId, entityType: "item", userId: "author" });

describe("events module", () => {
  it("emits an event without an error", async () => {
    await expect(emitEvent(db, event("item.create", "e0"))).resolves.toBeUndefined();
  });

  it("writes audit log with correct input", async () => {
    await emitEvent(db, event("item.create", "e1"));
    expect(auditOf("e1")).toMatchObject([{ action: "item.create", entityType: "item", userId: "author" }]);
  });

  it("passes metadata to audit log", async () => {
    const metadata = { field: "title", oldValue: "A", newValue: "B" };
    await emitEvent(db, { ...event("item.update", "e2"), metadata });
    expect(JSON.parse(String(auditOf("e2")[0]?.metadata))).toEqual(metadata);
  });

  it("dispatches webhooks for the event", async () => {
    await emitEvent(db, event("item.delete", "e3"));
    const queued = db.select().from(job).where(eq(job.name, "webhook.deliver")).all();
    expect(queued.map((row) => row.payload)).toContainEqual({
      data: { entityId: "e3", entityType: "item" },
      endpointId: "hook",
      eventType: "item.delete",
    });
  });

  it("does not throw when webhook dispatch fails", async () => {
    db.run(sql`ALTER TABLE webhook_endpoint RENAME TO webhook_endpoint_gone`);
    const output = spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      await expect(emitEvent(db, event("item.create", "e4"))).resolves.toBeUndefined();
      expect(output.mock.calls.join()).toContain("Webhook dispatch failed");
    } finally {
      output.mockRestore();
      db.run(sql`ALTER TABLE webhook_endpoint_gone RENAME TO webhook_endpoint`);
    }
  });

  it("writes audit log even when webhook dispatch fails", async () => {
    db.run(sql`ALTER TABLE webhook_endpoint RENAME TO webhook_endpoint_gone`);
    const output = spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      await emitEvent(db, event("item.create", "e5")).catch(() => undefined);
      expect(auditOf("e5")).toHaveLength(1);
    } finally {
      output.mockRestore();
      db.run(sql`ALTER TABLE webhook_endpoint_gone RENAME TO webhook_endpoint`);
    }
  });
});
