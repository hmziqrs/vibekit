import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import type Stripe from "stripe";

import { changePlan } from "#lib/domains/billing/service.server.ts";
import {
  MAX_STRIPE_RETRIES,
  processStripeEvent,
  recordStripeFailure,
} from "#lib/domains/billing/stripe-events.server.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import * as tables from "#lib/server/db/tables/index.ts";
import type { EmailService } from "#lib/server/email/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const emails = new Proxy({} as EmailService, { get: () => () => Promise.resolve({ success: true }) });
const stripe = { invoicePayments: { list: () => Promise.resolve({ data: [] }) } } as unknown as Stripe;

function billing() {
  const db = createTestDb();
  db.insert(tables.user)
    .values([
      { id: "ann", name: "Ann", email: "ann@example.com" },
      { id: "meta", name: "Meta", email: "meta@example.com" },
    ])
    .run();
  db.insert(tables.subscriptionPlan)
    .values([
      { id: "plan", slug: "starter-test", name: "Starter", interval: "month", priceInCents: 500 },
      { id: "legacy", slug: "legacy-test", name: "Legacy", interval: "month", priceInCents: 700, isActive: false },
    ])
    .run();
  return db;
}

function subscribed(db = billing()) {
  db.insert(tables.subscription)
    .values({
      id: "local",
      userId: "ann",
      planId: "plan",
      status: "active",
      stripeCustomerId: "cus_1",
      stripeSubscriptionId: "sub_1",
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 86_400_000),
    })
    .run();
  return db;
}

let events = 0;

function deliver(db: Db, type: string, object: Record<string, unknown>, id = `evt_${(events += 1)}`) {
  const event = { id, type, created: Math.floor(Date.now() / 1000), data: { object } } as unknown as Stripe.Event;
  return processStripeEvent({ db, emails, stripe }, event);
}

const paid = (fields: Record<string, unknown> = {}) => ({
  id: "in_1",
  subscription: "sub_1",
  amount_paid: 500,
  currency: "usd",
  ...fields,
});

const invoices = (db: Db) => db.select().from(tables.invoice).all();
const subscriptions = (db: Db) => db.select().from(tables.subscription).all();
const methods = (db: Db) => db.select().from(tables.paymentMethod).all();
const eventRow = (db: Db, id: string) =>
  db.select().from(tables.stripeWebhookEvent).where(eq(tables.stripeWebhookEvent.eventId, id)).get();

describe("invoice idempotency", () => {
  it("keeps one invoice when the same Stripe invoice arrives in two events", async () => {
    const db = subscribed();
    await deliver(db, "invoice.payment_succeeded", paid());
    await deliver(db, "invoice.payment_succeeded", paid({ amount_paid: 999 }));
    expect(invoices(db).map((row) => row.amountInCents)).toEqual([500]);
  });

  it("inserts an invoice seen for the first time", async () => {
    const db = subscribed();
    await deliver(db, "invoice.payment_succeeded", paid({ id: "in_new" }));
    expect(invoices(db)).toMatchObject([{ stripeInvoiceId: "in_new", status: "paid" }]);
  });
});

describe("invoice userId resolution", () => {
  async function ownerAfter(db: Db, fields: Record<string, unknown>) {
    await deliver(db, "invoice.payment_succeeded", paid(fields));
    return invoices(db)[0]?.userId;
  }

  it("falls back to the subscription's user when metadata is missing", async () => {
    expect(await ownerAfter(subscribed(), {})).toBe("ann");
  });

  it("prefers the user named in metadata", async () => {
    expect(await ownerAfter(subscribed(), { metadata: { userId: "meta" } })).toBe("meta");
  });

  it("stores no user when neither metadata nor a subscription names one", async () => {
    expect(await ownerAfter(billing(), {})).toBeNull();
  });
});

describe("payment_failed updates subscription status", () => {
  it("marks the subscription past_due", async () => {
    const db = subscribed();
    await deliver(db, "invoice.payment_failed", {
      id: "in_1",
      subscription: "sub_1",
      amount_due: 500,
      currency: "usd",
    });
    expect(subscriptions(db)[0]?.status).toBe("past_due");
  });
});

describe("checkout planId validation", () => {
  const session = { client_reference_id: "ann", subscription: "sub_new", customer: "cus_new" };

  it("creates nothing for a checkout without a planId", async () => {
    const db = billing();
    await deliver(db, "checkout.session.completed", session);
    expect(subscriptions(db)).toHaveLength(0);
  });

  it("uses the planId from checkout metadata", async () => {
    const db = billing();
    await deliver(db, "checkout.session.completed", { ...session, metadata: { planId: "plan" } });
    expect(subscriptions(db)).toMatchObject([{ planId: "plan", userId: "ann", status: "active" }]);
  });
});

describe("plan isActive check", () => {
  function change(newPlanId: string) {
    const db = subscribed();
    db.insert(tables.subscriptionPlan)
      .values({ id: "free", slug: "free-test", name: "Free", interval: "month", priceInCents: 0 })
      .run();
    db.update(tables.subscription).set({ stripeSubscriptionId: null }).run();
    const env = { origin: "http://localhost:3000", STRIPE_SECRET_KEY: undefined };
    return changePlan({ db, env }, { organizationId: null, userId: "ann" }, { newPlanId });
  }

  it("blocks a change to an inactive plan", async () => {
    await expect(change("legacy")).rejects.toThrow("Plan is not available");
  });

  it("allows a change to an active plan", async () => {
    expect(await change("free")).toMatchObject({ success: true });
  });
});

describe("webhook event idempotency", () => {
  it("skips an event id that was already processed", async () => {
    const db = subscribed();
    await deliver(db, "invoice.payment_succeeded", paid(), "evt_same");
    expect(await deliver(db, "invoice.payment_succeeded", paid({ id: "in_2" }), "evt_same")).toBe("duplicate");
    expect(invoices(db)).toHaveLength(1);
  });

  it("records the event id after processing", async () => {
    const db = subscribed();
    await deliver(db, "invoice.payment_succeeded", paid(), "evt_new");
    expect(eventRow(db, "evt_new")).toMatchObject({ eventType: "invoice.payment_succeeded", status: "processed" });
  });

  it("processes concurrent deliveries of one event once", async () => {
    const db = subscribed();
    const twice = [0, 1].map(() => deliver(db, "invoice.payment_succeeded", paid(), "evt_race"));
    expect((await Promise.all(twice)).toSorted()).toEqual(["duplicate", "processed"]);
  });
});

const card = {
  id: "pm_1",
  customer: "cus_1",
  type: "card",
  card: { brand: "visa", exp_month: 12, exp_year: 2028, last4: "4242" },
};

describe("payment_method.attached", () => {
  it("stores the card when the customer has a subscription", async () => {
    const db = subscribed();
    await deliver(db, "payment_method.attached", card);
    expect(methods(db)).toMatchObject([{ stripePaymentMethodId: "pm_1", userId: "ann", last4: "4242", type: "card" }]);
  });

  it("skips a customer with no subscription", async () => {
    const db = billing();
    await deliver(db, "payment_method.attached", card);
    expect(methods(db)).toHaveLength(0);
  });

  it("skips a card that is already stored", async () => {
    const db = subscribed();
    await deliver(db, "payment_method.attached", card);
    await deliver(db, "payment_method.attached", card);
    expect(methods(db)).toHaveLength(1);
  });
});

describe("payment_method.detached", () => {
  it("deletes the card by its Stripe id", async () => {
    const db = subscribed();
    await deliver(db, "payment_method.attached", card);
    await deliver(db, "payment_method.detached", { id: "pm_1" });
    expect(methods(db)).toHaveLength(0);
  });
});

describe("charge.refunded", () => {
  async function statusAfterRefund(invoice: string | null) {
    const db = subscribed();
    await deliver(db, "invoice.payment_succeeded", paid());
    await deliver(db, "charge.refunded", { id: "ch_1", invoice, refunded: true });
    return invoices(db)[0]?.status;
  }

  it("voids the invoice named by the charge", async () => {
    expect(await statusAfterRefund("in_1")).toBe("void");
  });

  it("leaves invoices alone when the charge has no invoice", async () => {
    expect(await statusAfterRefund(null)).toBe("paid");
  });
});

describe("customer.subscription.trial_will_end", () => {
  it("marks the subscription as trialing", async () => {
    const db = subscribed();
    await deliver(db, "customer.subscription.trial_will_end", { id: "sub_1" });
    expect(subscriptions(db)[0]?.status).toBe("trialing");
  });
});

describe("customer.subscription.created", () => {
  const created = (metadata: Record<string, string>) => ({
    id: "sub_new",
    customer: "cus_new",
    current_period_start: 1_717_200_000,
    current_period_end: 1_719_792_000,
    metadata,
  });

  async function after(db: Db, metadata: Record<string, string>) {
    await deliver(db, "customer.subscription.created", created(metadata));
    return subscriptions(db);
  }

  it("creates a subscription when metadata names a plan and a user", async () => {
    const [row] = await after(billing(), { planId: "plan", userId: "ann" });
    expect(row).toMatchObject({ planId: "plan", userId: "ann", stripeSubscriptionId: "sub_new" });
    expect(row?.currentPeriodEnd).toEqual(new Date(1_719_792_000_000));
  });

  it("skips a subscription that already exists", async () => {
    const db = billing();
    await after(db, { planId: "plan", userId: "ann" });
    expect(await after(db, { planId: "plan", userId: "ann" })).toHaveLength(1);
  });

  it("skips when metadata has no planId", async () => {
    expect(await after(billing(), { userId: "ann" })).toHaveLength(0);
  });

  it("skips when metadata has no userId", async () => {
    expect(await after(billing(), { planId: "plan" })).toHaveLength(0);
  });
});

describe("stripe webhook retry logic", () => {
  const event = { id: "evt_fail", type: "invoice.payment_succeeded" };

  function failures(count: number, db = createTestDb(), error: unknown = new Error("DB connection lost")) {
    for (let index = 0; index < count; index++) recordStripeFailure(db, event, error);
    return db;
  }

  function delayAfter(count: number) {
    const before = Date.now();
    const next = eventRow(failures(count), "evt_fail")?.nextRetryAt?.getTime() ?? 0;
    return next - before;
  }

  it("records the failed event with its error message", () => {
    expect(eventRow(failures(1), "evt_fail")).toMatchObject({ errorMessage: "DB connection lost", retryCount: 1 });
  });

  it("backs off exponentially up to a minute", () => {
    const delays = [1, 2, 3, 4, 5].map((count) => Math.round(delayAfter(count) / 1000));
    expect(delays).toEqual([1, 5, 25, 60, 60]);
  });

  it("marks the event failed after the last retry", () => {
    expect(eventRow(failures(MAX_STRIPE_RETRIES + 1), "evt_fail")?.status).toBe("failed");
  });

  it("marks the event retrying while retries remain", () => {
    expect(eventRow(failures(3), "evt_fail")?.status).toBe("retrying");
  });

  it("describes a thrown value that is not an Error", () => {
    const db = failures(1, createTestDb(), "string error");
    expect(eventRow(db, "evt_fail")?.errorMessage).toBe("Unknown error");
  });

  it("processes a redelivered event that is still retrying", async () => {
    const db = failures(2, subscribed());
    expect(await deliver(db, event.type, paid(), event.id)).toBe("processed");
  });

  it("leaves a processed event alone when a failure is reported for it", async () => {
    const db = subscribed();
    await deliver(db, event.type, paid(), event.id);
    failures(1, db);
    expect(eventRow(db, "evt_fail")).toMatchObject({ status: "processed", retryCount: 0 });
  });

  it("schedules the next retry in the future", () => {
    expect(delayAfter(3)).toBeGreaterThan(0);
    expect(delayAfter(3)).toBeLessThanOrEqual(60_000);
  });

  it("schedules no retry once retries are used up", () => {
    expect(eventRow(failures(MAX_STRIPE_RETRIES + 1), "evt_fail")?.nextRetryAt).toBeNull();
  });
});

describe("duplicate invoice inserts", () => {
  const row = { amountInCents: 1, currency: "usd", status: "paid" as const, stripeInvoiceId: "in_dup" };

  it("are refused by a unique constraint", () => {
    const db = billing();
    db.insert(tables.invoice).values(row).run();
    expect(() => db.insert(tables.invoice).values(row).run()).toThrow();
  });

  it("do not hide other database errors", async () => {
    const db = subscribed();
    const broken = deliver(db, "invoice.payment_succeeded", paid({ amount_paid: "not a number" }), "evt_broken");
    await expect(broken).rejects.toThrow();
    expect(eventRow(db, "evt_broken")).toBeUndefined();
  });

  it("never happen when two events deliver one invoice at once", async () => {
    const db = subscribed();
    await Promise.all([0, 1].map(() => deliver(db, "invoice.payment_succeeded", paid())));
    expect(invoices(db)).toHaveLength(1);
  });
});
