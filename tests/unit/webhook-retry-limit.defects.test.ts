import { describe, expect, it, spyOn } from "bun:test";

import { user, webhookDelivery, webhookEndpoint } from "#lib/server/db/tables/index.ts";
import * as safeFetchModule from "#lib/server/http/safe-fetch.server.ts";
import { processRetryableDeliveries, retryWebhookDelivery } from "#lib/domains/webhooks/delivery.server.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const posted = spyOn(safeFetchModule, "safeFetch").mockImplementation(() =>
  Promise.resolve(new Response("down", { status: 500 })),
);

function retrying(attemptCount: number) {
  const db = createTestDb();
  db.insert(user).values({ id: "owner", name: "Ada", email: "ada@example.com" }).run();
  db.insert(webhookEndpoint)
    .values({
      id: "endpoint",
      events: ["*"],
      url: "https://hooks.example.test/a",
      secret: "whsec_test",
      userId: "owner",
    })
    .run();
  db.insert(webhookDelivery)
    .values({
      id: "delivery",
      endpointId: "endpoint",
      eventType: "item.create",
      payload: {},
      attemptCount,
      status: "retrying",
    })
    .run();
  posted.mockClear();
  return { db, row: () => db.select().from(webhookDelivery).all()[0] };
}

describe("a delivery whose last attempt crashed", () => {
  it("is marked failed without another post", async () => {
    const { db, row } = retrying(5);

    await retryWebhookDelivery(db, "delivery");

    expect(posted).not.toHaveBeenCalled();
    expect(row()).toMatchObject({ attemptCount: 5, nextRetryAt: null, status: "failed" });
  });

  it("is posted once more when one attempt is left, then fails", async () => {
    const { db, row } = retrying(4);

    await retryWebhookDelivery(db, "delivery");
    await processRetryableDeliveries(db);

    expect(posted).toHaveBeenCalledTimes(1);
    expect(row()).toMatchObject({ attemptCount: 5, status: "failed" });
  });
});
