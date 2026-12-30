import { createUser, deps } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { jobs as integrationJobs } from "#lib/domains/integrations/jobs.server.ts";
import { deliverJob, jobs as webhookJobs } from "#lib/domains/webhooks/jobs.server.ts";
import * as tables from "#lib/server/db/tables/index.ts";
import { emitEvent } from "#lib/domains/webhooks/events.server.ts";

const addEndpoint = (userId: string, events: string[], active = true) => {
  const id = Bun.randomUUIDv7();
  deps.db
    .insert(tables.webhookEndpoint)
    .values({ id, userId, events, active, url: "https://127.0.0.1/hook", secret: "whsec_test" })
    .run();
  return id;
};

const queuedFor = (endpointId: string) =>
  deps.db
    .select()
    .from(tables.job)
    .where(eq(tables.job.name, "webhook.deliver"))
    .all()
    .filter((row) => row.payload["endpointId"] === endpointId);

const deliveriesTo = (endpointId: string) =>
  deps.db.select().from(tables.webhookDelivery).where(eq(tables.webhookDelivery.endpointId, endpointId)).all();

describe("event jobs", () => {
  it("emitEvent enqueues one delivery for each active subscribed endpoint of the user", async () => {
    const userId = createUser();
    const all = addEndpoint(userId, ["*"]);
    const exact = addEndpoint(userId, ["item.create"]);
    const other = addEndpoint(userId, ["item.delete"]);
    const inactive = addEndpoint(userId, ["*"], false);
    const stranger = addEndpoint(createUser(), ["*"]);
    await emitEvent(deps.db, { action: "item.create", entityId: "i1", entityType: "item", userId });

    expect([all, exact, other, inactive, stranger].map((id) => queuedFor(id).length)).toEqual([1, 1, 0, 0, 0]);
    expect(queuedFor(all)[0]?.payload).toEqual({
      data: { entityId: "i1", entityType: "item" },
      endpointId: all,
      eventType: "item.create",
    });
  });

  it("webhook.deliver completes without a delivery when the endpoint is missing or inactive", async () => {
    const inactive = addEndpoint(createUser(), ["*"], false);
    for (const endpointId of [inactive, "missing"]) {
      await deliverJob({
        deps,
        jobId: Bun.randomUUIDv7(),
        payload: { data: {}, endpointId, eventType: "item.create" },
      });
    }
    expect(deliveriesTo(inactive)).toEqual([]);
  });

  it("webhook.deliver records one delivery when the job runs twice", async () => {
    const endpointId = addEndpoint(createUser(), ["*"]);
    const run = { deps, jobId: Bun.randomUUIDv7(), payload: { data: {}, endpointId, eventType: "item.create" } };
    await deliverJob(run);
    await deliverJob(run);
    expect(deliveriesTo(endpointId).map((row) => [row.id, row.status])).toEqual([[run.jobId, "retrying"]]);
  });

  it("registers the event job handlers and schedules", () => {
    const names = [...Object.keys(webhookJobs.handlers), ...Object.keys(integrationJobs.handlers)];
    expect(names.toSorted()).toEqual([
      "integration.dispatch",
      "webhook.audit-relay",
      "webhook.deliver",
      "webhook.retry-due",
    ]);
    expect(webhookJobs.schedules?.map((schedule) => schedule.name)).toEqual([
      "webhook.retry-due",
      "webhook.audit-relay",
    ]);
  });
});
