import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { addUsage, usageSummary } from "#lib/domains/billing/service.server.ts";
import { subscription, subscriptionPlan, usageRecord, user } from "#lib/server/db/tables/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const DAY_MS = 86_400_000;

function setup(features: unknown) {
  const db = createTestDb();
  db.insert(user).values({ id: "u1", name: "A", email: "a@example.com" }).run();
  db.insert(subscriptionPlan)
    .values({
      id: "p1",
      interval: "month",
      name: "Pro",
      priceInCents: 1000,
      slug: "overage-test",
      features: features === null ? null : JSON.stringify(features),
    })
    .run();
  db.insert(subscription)
    .values({
      id: "s1",
      userId: "u1",
      planId: "p1",
      status: "active",
      currentPeriodStart: new Date(Date.now() - DAY_MS),
      currentPeriodEnd: new Date(Date.now() + DAY_MS),
    })
    .run();
  const use = (quantity: number, metricType: "api_calls" | "storage" = "api_calls") =>
    addUsage(db, "u1", { metricType, quantity });
  const recorded = () => db.select().from(usageRecord).where(eq(usageRecord.subscriptionId, "s1")).all();
  return { db, use, recorded };
}

const limited = (rate: number) => ({ limits: { api_calls: 1000 }, overagePricing: { api_calls: rate } });

describe("usage limits and overage", () => {
  it("records usage under the limit without overage", async () => {
    const { use } = setup(limited(2));
    expect(await use(500)).toEqual({
      overage: { costInCents: 0, rateInCents: 2, units: 0 },
      remaining: 500,
      success: true,
    });
  });

  it("allows usage that hits the limit exactly", async () => {
    const { use } = setup(limited(0));
    await use(900);
    expect(await use(100)).toMatchObject({ remaining: 0, overage: { units: 0 } });
  });

  it("refuses usage over a limit that has no overage price", async () => {
    const { use, recorded } = setup(limited(0));
    await use(999);
    await expect(use(2)).rejects.toThrow("Usage limit exceeded for api_calls: 999/1000");
    expect(recorded()).toHaveLength(1);
  });

  it("allows usage over a priced limit and reports units and cost", async () => {
    const { use } = setup(limited(5));
    await use(950);
    expect(await use(100)).toEqual({
      overage: { costInCents: 250, rateInCents: 5, units: 50 },
      remaining: 0,
      success: true,
    });
  });

  it.each([
    ["null features", null],
    ["a legacy feature list", ["Unlimited items", "Priority support"]],
  ])("sets no limit for %s", async (_label, features) => {
    const { use } = setup(features);
    expect(await use(100_000)).toMatchObject({ remaining: null, overage: { costInCents: 0, units: 0 } });
  });

  it("tracks each metric on its own", async () => {
    const { db, use } = setup({
      limits: { api_calls: 50, storage: 100 },
      overagePricing: { api_calls: 1, storage: 5 },
    });
    await use(55);
    await use(80, "storage");
    expect(await usageSummary(db, "u1")).toMatchObject([
      { metricType: "api_calls", current: 55, limit: 50, overage: { units: 5, costInCents: 5 } },
      { metricType: "storage", current: 80, limit: 100, overage: { units: 0, costInCents: 0 } },
    ]);
  });
});
