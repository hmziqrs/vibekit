import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { eq } from "drizzle-orm";

import { changePlan, setDefaultPaymentMethod, type Billing } from "#lib/domains/billing/service.server.ts";
import { getStripeClient, resetStripeClient } from "#lib/server/billing/stripe.ts";
import * as tables from "#lib/server/db/tables/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const KEY = "sk_test_vibekit";

afterEach(() => resetStripeClient());

function client() {
  const stripe = getStripeClient(KEY);
  if (!stripe) throw new Error("no client");
  return stripe;
}

function billing(secretKey: string | undefined): Billing {
  const db = createTestDb();
  db.insert(tables.user).values({ id: "owner", name: "Ann", email: "ann@example.com" }).run();
  db.insert(tables.subscriptionPlan)
    .values([
      {
        id: "small",
        slug: "small-test",
        name: "Small",
        interval: "month",
        priceInCents: 500,
        stripePriceId: "price_s",
      },
      { id: "big", slug: "big-test", name: "Big", interval: "month", priceInCents: 900, stripePriceId: "price_b" },
    ])
    .run();
  db.insert(tables.subscription)
    .values({
      id: "sub",
      userId: "owner",
      planId: "small",
      status: "active",
      stripeCustomerId: "cus_1",
      stripeSubscriptionId: "sub_1",
      currentPeriodStart: new Date(Date.now() - 86_400_000),
      currentPeriodEnd: new Date(Date.now() + 86_400_000),
    })
    .run();
  db.insert(tables.paymentMethod)
    .values({ id: "card", userId: "owner", stripePaymentMethodId: "pm_1", type: "card" })
    .run();
  return { db, env: { origin: "http://localhost:3000", STRIPE_SECRET_KEY: secretKey } };
}

describe("Stripe client key caching", () => {
  it("returns no client for an empty key", () => {
    expect(getStripeClient()).toBeNull();
    expect(getStripeClient("")).toBeNull();
  });

  it("reuses the client while the key stays the same", () => {
    const first = client();
    expect(client()).toBe(first);
    expect(getStripeClient("sk_test_other")).not.toBe(first);
  });

  it("builds a new client after a reset", () => {
    const first = client();
    resetStripeClient();
    expect(client()).not.toBe(first);
  });
});

describe("Stripe plan change: existing item ID", () => {
  it("replaces the price on the subscription's existing item", async () => {
    const stripe = client();
    const list = spyOn(stripe.subscriptionItems, "list").mockResolvedValue({ data: [{ id: "si_9" }] } as never);
    const update = spyOn(stripe.subscriptions, "update").mockResolvedValue({} as never);
    await changePlan(billing(KEY), { organizationId: null, userId: "owner" }, { newPlanId: "big" });
    expect(list).toHaveBeenCalledWith({ subscription: "sub_1" });
    expect(update).toHaveBeenCalledWith("sub_1", {
      items: [{ id: "si_9", price: "price_b" }],
      proration_behavior: "create_prorations",
    });
  });
});

describe("Coupon schema notNull constraints", () => {
  const values = { code: "TEN", name: "Ten", percentOff: 10 };

  it("stores a coupon", () => {
    const { db } = billing(undefined);
    db.insert(tables.coupon).values(values).run();
    expect(db.select().from(tables.coupon).all()).toHaveLength(1);
  });

  it("defaults the currency and requires a percentage", () => {
    const { db } = billing(undefined);
    db.insert(tables.coupon).values(values).run();
    expect(db.select().from(tables.coupon).get()).toMatchObject({ currency: "usd", percentOff: 10 });
    const incomplete = { code: "NONE", name: "None" } as typeof tables.coupon.$inferInsert;
    expect(() => db.insert(tables.coupon).values(incomplete).run()).toThrow();
  });
});

describe("Payment method null guard", () => {
  it("answers unavailable without touching the card when Stripe is not configured", async () => {
    const context = billing(undefined);
    await expect(setDefaultPaymentMethod(context, "owner", "card")).rejects.toMatchObject({ status: 503 });
    const card = context.db.select().from(tables.paymentMethod).where(eq(tables.paymentMethod.id, "card")).get();
    expect(card?.isDefault).toBe(false);
  });

  it("tells the Stripe customer about the new default when a client exists", async () => {
    const update = spyOn(client().customers, "update").mockResolvedValue({} as never);
    await setDefaultPaymentMethod(billing(KEY), "owner", "card");
    expect(update).toHaveBeenCalledWith("cus_1", { invoice_settings: { default_payment_method: "pm_1" } });
  });
});
