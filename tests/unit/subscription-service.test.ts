import { afterEach, beforeEach, describe, expect, it, setSystemTime } from "bun:test";
import { asc, eq } from "drizzle-orm";

import * as service from "#lib/domains/billing/subscriptions.server.ts";
import {
  invoice,
  organization,
  stripeWebhookEvent,
  subscription,
  subscriptionEvent,
  subscriptionPlan,
  usageRecord,
  user,
} from "#lib/server/db/tables/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const {
  calculateProration,
  cancelSubscription,
  changeSubscriptionPlan,
  createPlan,
  getActivePlans,
  getAllPlans,
  getPlanById,
  getPlanBySlug,
  getSubscriptionById,
  insertUsage,
  reactivateSubscription,
  updatePlan,
  usageLimitOf,
} = service;

let db = createTestDb();

beforeEach(() => {
  db = createTestDb();
  db.delete(subscriptionPlan).run();
  db.insert(user).values({ id: "user-1", name: "Ada", email: "ada@example.com" }).run();
});

afterEach(() => {
  setSystemTime();
});

const may = new Date("2026-05-01");
const june = new Date("2026-06-01");
const period = { currentPeriodStart: may, currentPeriodEnd: june };
const usagePeriod = { periodStart: may, periodEnd: june };

function addPlan(id: string, values: Partial<typeof subscriptionPlan.$inferInsert> = {}): string {
  db.insert(subscriptionPlan)
    .values({ id, name: id, slug: id, interval: "month", priceInCents: 2900, ...values })
    .run();
  return id;
}

type SubscriptionValues = Partial<typeof subscription.$inferInsert>;

function addSubscription(id: string, values: SubscriptionValues = {}): string {
  const planId = values.planId ?? "plan-1";
  if (!db.select().from(subscriptionPlan).where(eq(subscriptionPlan.id, planId)).get()) addPlan(planId);
  db.insert(subscription)
    .values({ id, planId, status: "active", userId: "user-1", ...period, ...values })
    .run();
  return id;
}

const storedSubscription = (id: string) => db.select().from(subscription).where(eq(subscription.id, id)).get();
const events = () => db.select().from(subscriptionEvent).orderBy(asc(subscriptionEvent.createdAt)).all();

describe("createPlan", () => {
  it("inserts a plan with defaults", async () => {
    const plan = await createPlan(db, { interval: "month", name: "Pro", priceInCents: 2900, slug: "pro" });

    expect(plan).toMatchObject({
      name: "Pro",
      priceInCents: 2900,
      slug: "pro",
      interval: "month",
      currency: "usd",
      isActive: true,
      trialDays: 0,
      sortOrder: 0,
    });
  });

  it("stringifies the features array", async () => {
    const plan = await createPlan(db, {
      features: ["API access", "Priority support"],
      interval: "year",
      name: "Enterprise",
      priceInCents: 9900,
      slug: "enterprise",
    });

    expect(plan?.features).toBe('["API access","Priority support"]');
  });

  it("stores no features when none are given", async () => {
    const plan = await createPlan(db, { interval: "month", name: "Basic", priceInCents: 0, slug: "basic" });

    expect(plan?.features).toBeNull();
  });
});

describe("plan changes", () => {
  it("updates only the provided fields", async () => {
    addPlan("plan-1", { slug: "keep" });

    const plan = await updatePlan(db, "plan-1", { name: "Pro Plus", priceInCents: 4900 });

    expect(plan).toMatchObject({ name: "Pro Plus", priceInCents: 4900, slug: "keep", interval: "month" });
  });

  it("stringifies features on update", async () => {
    addPlan("plan-1");

    expect((await updatePlan(db, "plan-1", { features: ["New feature"] }))?.features).toBe('["New feature"]');
  });

  it("deactivates a plan", async () => {
    addPlan("plan-1");

    await service.deactivatePlan(db, "plan-1");

    expect((await getPlanById(db, "plan-1"))?.isActive).toBe(false);
  });
});

describe("plan queries", () => {
  beforeEach(() => {
    addPlan("second", { sortOrder: 2 });
    addPlan("first", { sortOrder: 1 });
    addPlan("retired", { sortOrder: 0, isActive: false });
  });

  it("lists the active plans in sort order", async () => {
    expect((await getActivePlans(db)).map((plan) => plan.id)).toEqual(["first", "second"]);
  });

  it("lists every plan", async () => {
    expect((await getAllPlans(db)).map((plan) => plan.id)).toEqual(["retired", "first", "second"]);
  });

  it("finds a plan by slug", async () => {
    expect(await getPlanBySlug(db, "first")).toMatchObject({ id: "first" });
  });

  it("finds no plan for an unknown slug", async () => {
    expect(await getPlanBySlug(db, "nope")).toBeUndefined();
  });

  it("finds a plan by id", async () => {
    expect(await getPlanById(db, "second")).toMatchObject({ id: "second" });
  });

  it("finds no plan for an unknown id", async () => {
    expect(await getPlanById(db, "nope")).toBeUndefined();
  });
});

describe("cancelSubscription", () => {
  it("marks the cancellation, keeps access until the period ends and logs it", async () => {
    addSubscription("sub-1");

    await cancelSubscription(db, "sub-1");

    expect(storedSubscription("sub-1")?.status).toBe("active");
    expect(storedSubscription("sub-1")?.canceledAt).toBeInstanceOf(Date);
    expect(events()[0]).toMatchObject({ type: "canceled", subscriptionId: "sub-1" });
  });

  it("throws when the subscription does not exist", async () => {
    await expect(cancelSubscription(db, "missing")).rejects.toThrow("Subscription not found");
  });

  it("throws when the subscription is already canceled", async () => {
    addSubscription("sub-1", { status: "canceled" });

    await expect(cancelSubscription(db, "sub-1")).rejects.toThrow("Cannot cancel subscription in 'canceled' state");
  });
});

describe("reactivateSubscription", () => {
  it("clears a pending cancellation and logs a renewal", async () => {
    addSubscription("sub-1", { canceledAt: new Date() });

    await reactivateSubscription(db, "sub-1");

    expect(storedSubscription("sub-1")).toMatchObject({ status: "active", canceledAt: null });
    expect(events()[0]?.type).toBe("renewed");
  });

  it("throws when the subscription does not exist", async () => {
    await expect(reactivateSubscription(db, "missing")).rejects.toThrow("Subscription not found");
  });

  it("throws when there is no pending cancellation", async () => {
    addSubscription("sub-1");

    await expect(reactivateSubscription(db, "sub-1")).rejects.toThrow("Subscription has no pending cancellation");
  });
});

describe("changeSubscriptionPlan", () => {
  async function change(oldPrice: number, newPrice: number) {
    addPlan("from", { priceInCents: oldPrice });
    addPlan("to", { priceInCents: newPrice });
    addSubscription("sub-1", { planId: "from" });
    return changeSubscriptionPlan(db, "sub-1", "to");
  }

  it("throws when the subscription does not exist", async () => {
    await expect(changeSubscriptionPlan(db, "missing", "plan-2")).rejects.toThrow("Subscription not found");
  });

  it("throws when the new plan does not exist", async () => {
    addSubscription("sub-1");

    await expect(changeSubscriptionPlan(db, "sub-1", "missing")).rejects.toThrow("New plan not found");
  });

  it("logs an upgrade when the new plan costs more", async () => {
    await change(0, 2900);

    expect(storedSubscription("sub-1")?.planId).toBe("to");
    expect(events()[0]).toMatchObject({ type: "upgraded", fromPlanId: "from", toPlanId: "to" });
  });

  it("logs a downgrade when the new plan costs less", async () => {
    await change(2900, 0);

    expect(events()[0]?.type).toBe("downgraded");
  });

  it("logs a downgrade when both plans cost the same", async () => {
    await change(2900, 2900);

    expect(events()[0]?.type).toBe("downgraded");
  });

  it("prorates from the period dates", async () => {
    setSystemTime(new Date("2026-05-16"));

    const result = await change(2000, 4900);

    expect(result.prorationAmountInCents).toBeGreaterThan(0);
    expect(result.prorationAmountInCents).toBeLessThan(4900);
  });

  it("charges the whole new price once the period is over", async () => {
    setSystemTime(new Date("2026-07-01"));

    expect((await change(0, 2900)).prorationAmountInCents).toBe(2900);
  });

  it("cannot hold a subscription whose old plan is gone", () => {
    expect(() =>
      db
        .insert(subscription)
        .values({ id: "orphan", planId: "gone", userId: "user-1", ...period })
        .run(),
    ).toThrow("FOREIGN KEY constraint failed");
  });
});

describe("calculateProration", () => {
  const prorate = (now: Date, oldPlanPriceInCents: number, newPlanPriceInCents: number) => {
    setSystemTime(now);
    return calculateProration({ ...period, oldPlanPriceInCents, newPlanPriceInCents });
  };

  it("returns the full new price when the period is over", () => {
    expect(prorate(new Date("2026-07-01"), 2900, 4900)).toBe(4900);
  });

  it("credits the unused part of the period", () => {
    const result = prorate(new Date("2026-05-16"), 2000, 4900);

    expect(result).toBeGreaterThan(2900);
    expect(result).toBeLessThan(4900);
  });

  it("never goes below zero", () => {
    expect(prorate(new Date("2026-05-15"), 10_000, 100)).toBe(0);
  });

  it("returns the full new price when the period has no length", () => {
    const input = { currentPeriodStart: may, currentPeriodEnd: may };

    expect(calculateProration({ ...input, newPlanPriceInCents: 2900, oldPlanPriceInCents: 0 })).toBe(2900);
  });

  it("returns 0 when moving to a free plan mid period", () => {
    expect(prorate(new Date("2026-05-15"), 2900, 0)).toBe(0);
  });

  it("returns the new price exactly at the period end", () => {
    expect(prorate(june, 2900, 4900)).toBe(4900);
  });

  it("returns 0 when the credit exceeds the new price", () => {
    expect(prorate(new Date("2026-05-02"), 10_000, 500)).toBe(0);
  });

  it("returns the new price on the boundary with nothing left to credit", () => {
    expect(prorate(june, 0, 2900)).toBe(2900);
  });
});

describe("usage", () => {
  const record = (quantity: number) =>
    insertUsage(db, { ...usagePeriod, metricType: "api_calls", quantity, subscriptionId: "sub-1" });
  const limit = () => usageLimitOf(db, { id: "sub-1", planId: "plan-1" }, { ...usagePeriod, metricType: "api_calls" });

  function subscribeTo(slug: string): void {
    addPlan("plan-1", { slug });
    addSubscription("sub-1");
  }

  it("inserts a usage record", () => {
    addSubscription("sub-1");

    record(1500);

    expect(db.select().from(usageRecord).all()[0]).toMatchObject({
      metricType: "api_calls",
      quantity: 1500,
      subscriptionId: "sub-1",
    });
  });

  it("has no limit when the plan defines none", () => {
    subscribeTo("enterprise");

    expect(limit()).toMatchObject({ exceeded: false, limit: null });
  });

  it("is exceeded when usage passes the plan limit", () => {
    subscribeTo("pro");
    record(55_000);

    expect(limit()).toMatchObject({ exceeded: true, limit: 50_000, current: 55_000 });
  });

  it("is not exceeded under the plan limit", () => {
    subscribeTo("pro");
    record(100);

    expect(limit()).toMatchObject({ exceeded: false, limit: 50_000, current: 100 });
  });
});

describe("current subscription lookups", () => {
  function addOrganization(id: string): string {
    db.insert(organization).values({ id, name: id, slug: id, ownerId: "user-1" }).run();
    return id;
  }

  it("returns the active subscription of a user", async () => {
    addSubscription("sub-1");

    expect(await service.getUserSubscription(db, "user-1")).toMatchObject({ id: "sub-1" });
  });

  it("returns nothing when the user has none", async () => {
    expect(await service.getUserSubscription(db, "user-1")).toBeUndefined();
  });

  it("returns the active subscription of an organization and not of its owner", async () => {
    addSubscription("sub-2", { organizationId: addOrganization("org-1") });

    expect(await service.getOrgSubscription(db, "org-1")).toMatchObject({ id: "sub-2" });
    expect(await service.getUserSubscription(db, "user-1")).toBeUndefined();
  });

  it("returns a subscription by id", async () => {
    addSubscription("sub-1");

    expect(await getSubscriptionById(db, "sub-1")).toMatchObject({ id: "sub-1", status: "active" });
  });

  it("returns nothing for an unknown id", async () => {
    expect(await getSubscriptionById(db, "missing")).toBeUndefined();
  });
});

describe("getBillingOverview", () => {
  it("counts subscriptions, revenue and recurring income", async () => {
    addPlan("monthly", { name: "Pro", priceInCents: 3000 });
    addPlan("yearly", { name: "Team", priceInCents: 12_000, interval: "year" });
    addSubscription("a", { planId: "monthly" });
    addSubscription("b", { planId: "yearly", status: "trialing" });
    addSubscription("c", { planId: "monthly", status: "canceled", canceledAt: new Date() });
    db.insert(invoice).values({ amountInCents: 7500, status: "paid", paidAt: new Date() }).run();
    db.insert(invoice).values({ amountInCents: 100, status: "open" }).run();

    const overview = await service.getBillingOverview(db);

    expect(overview).toMatchObject({
      activeSubscriptions: 2,
      totalSubscriptions: 3,
      mrr: 4000,
      arr: 48_000,
      arpu: 2000,
      netRevenue30d: 7500,
      churnedLast30Days: 1,
      trialSubscriptions: 1,
    });
    expect(overview.planDistribution.toSorted((a, b) => a.planName.localeCompare(b.planName))).toEqual([
      { count: 1, planName: "Pro" },
      { count: 1, planName: "Team" },
    ]);
  });

  it("is all zeros on an empty database", async () => {
    expect(await service.getBillingOverview(db)).toEqual({
      activeSubscriptions: 0,
      totalSubscriptions: 0,
      planDistribution: [],
      mrr: 0,
      arr: 0,
      arpu: 0,
      netRevenue30d: 0,
      churnedLast30Days: 0,
      trialSubscriptions: 0,
    });
  });
});

describe("getFailedStripeWebhooks", () => {
  it("returns failed and retrying events, newest first", async () => {
    const add = (eventId: string, status: "failed" | "processed" | "retrying", createdAt: Date) =>
      db.insert(stripeWebhookEvent).values({ eventId, eventType: "invoice.paid", status, createdAt }).run();
    add("old", "failed", may);
    add("done", "processed", may);
    add("new", "retrying", june);

    expect((await service.getFailedStripeWebhooks(db)).map((event) => event.eventId)).toEqual(["new", "old"]);
  });
});
