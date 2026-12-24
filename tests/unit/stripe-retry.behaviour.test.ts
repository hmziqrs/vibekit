import { createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

import { stripeWebhookEvent } from "#lib/server/db/tables/index.ts";

const cookie = sessionCookie(createUser({ role: "admin", twoFactorEnabled: true }));

async function retry(id: string) {
  const response = await send(`/api/admin/billing/stripe-events/${id}/retry`, {
    method: "POST",
    headers: { cookie, origin: ORIGIN, "content-length": "0" },
  });
  const body = (await response.json()) as { error?: { message: string } };
  return { status: response.status, message: body.error?.message };
}

function addEvent(status: "failed" | "processed", retryCount: number): string {
  const id = Bun.randomUUIDv7();
  deps.db
    .insert(stripeWebhookEvent)
    .values({ id, eventId: `evt_${id}`, eventType: "invoice.paid", status, retryCount })
    .run();
  return id;
}

describe("retrying a Stripe event", () => {
  it("refuses an event that does not exist", async () => {
    expect(await retry(Bun.randomUUIDv7())).toEqual({ status: 400, message: "Event not found" });
  });

  it("refuses a processed event", async () => {
    expect(await retry(addEvent("processed", 1))).toEqual({ status: 400, message: "Event already processed" });
  });

  it("refuses an event that used every retry", async () => {
    expect(await retry(addEvent("failed", 99))).toEqual({ status: 400, message: "Max retries exceeded" });
  });
});
