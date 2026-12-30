import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import {
  assignVariant,
  calculateZTest,
  createExperiment,
  deleteExperiment,
  getExperiment,
  getExperimentResults,
  getExperimentVariants,
  recordEvent,
  updateExperiment,
} from "#lib/domains/experiments/ab-testing.server.ts";
import * as tables from "#lib/server/db/tables/index.ts";
import {
  assignVariantSchema,
  createExperimentSchema,
  listExperimentsSchema,
  recordEventSchema,
  updateExperimentSchema,
} from "#lib/domains/experiments/contract.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const split = () => [
  { isControl: true, name: "Control", trafficPercentage: 50 },
  { name: "Variant", trafficPercentage: 50 },
];

describe("a/B Testing Validators", () => {
  describe("createExperimentSchema", () => {
    it("validates a valid experiment", () => {
      const result = createExperimentSchema.safeParse({
        key: "checkout-redesign",
        name: "Checkout Redesign",
        targetMetric: "conversion_rate",
        variants: [
          { isControl: true, name: "Control", trafficPercentage: 50 },
          { isControl: false, name: "Variant A", trafficPercentage: 50 },
        ],
      });
      expect(result.success).toBe(true);
    });

    it("rejects empty key", () => {
      const result = createExperimentSchema.safeParse({
        key: "",
        name: "Test",
        targetMetric: "conv",
        variants: split(),
      });
      expect(result.success).toBe(false);
    });

    it("rejects fewer than 2 variants", () => {
      const result = createExperimentSchema.safeParse({
        key: "test",
        name: "Test",
        targetMetric: "conv",
        variants: [{ name: "Only", trafficPercentage: 100 }],
      });
      expect(result.success).toBe(false);
    });

    it("rejects more than 10 variants", () => {
      const result = createExperimentSchema.safeParse({
        key: "test",
        name: "Test",
        targetMetric: "conv",
        variants: Array.from({ length: 11 }, (_, i) => ({
          isControl: i === 0,
          name: `V${i}`,
          trafficPercentage: i === 0 ? 10 : 9,
        })),
      });
      expect(result.success).toBe(false);
    });

    it("rejects traffic percentage of 0", () => {
      const result = createExperimentSchema.safeParse({
        key: "test",
        name: "Test",
        targetMetric: "conv",
        variants: [
          { isControl: true, name: "Control", trafficPercentage: 100 },
          { name: "Variant", trafficPercentage: 0 },
        ],
      });
      expect(result.success).toBe(false);
    });

    it("trims whitespace from key and name", () => {
      const result = createExperimentSchema.safeParse({
        key: "  test-key  ",
        name: "  Test Name  ",
        targetMetric: "metric",
        variants: split(),
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.key).toBe("test-key");
        expect(result.data.name).toBe("Test Name");
      }
    });
  });

  describe("updateExperimentSchema", () => {
    it("validates status update", () => {
      const result = updateExperimentSchema.safeParse({ status: "running" });
      expect(result.success).toBe(true);
    });

    it("validates partial update", () => {
      const result = updateExperimentSchema.safeParse({ name: "Updated" });
      expect(result.success).toBe(true);
    });

    it("rejects invalid status", () => {
      const result = updateExperimentSchema.safeParse({ status: "invalid" });
      expect(result.success).toBe(false);
    });

    it("validates winning variant null", () => {
      const result = updateExperimentSchema.safeParse({ winningVariantId: null });
      expect(result.success).toBe(true);
    });
  });

  describe("assignVariantSchema", () => {
    it("validates with userId", () => {
      const result = assignVariantSchema.safeParse({ userId: "user-123" });
      expect(result.success).toBe(true);
    });

    it("validates with sessionId", () => {
      const result = assignVariantSchema.safeParse({ sessionId: "sess-456" });
      expect(result.success).toBe(true);
    });

    it("validates empty input", () => {
      const result = assignVariantSchema.safeParse({});
      expect(result.success).toBe(true);
    });
  });

  describe("recordEventSchema", () => {
    it("validates conversion event", () => {
      const result = recordEventSchema.safeParse({
        eventName: "purchase",
        eventType: "conversion",
      });
      expect(result.success).toBe(true);
    });

    it("validates custom event with value", () => {
      const result = recordEventSchema.safeParse({
        eventName: "scroll_depth",
        eventType: "custom",
        eventValue: 75,
        metadata: { page: "/checkout" },
      });
      expect(result.success).toBe(true);
    });

    it("rejects invalid event type", () => {
      const result = recordEventSchema.safeParse({
        eventName: "test",
        eventType: "invalid",
      });
      expect(result.success).toBe(false);
    });

    it("rejects missing eventName", () => {
      const result = recordEventSchema.safeParse({
        eventType: "conversion",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("listExperimentsSchema", () => {
    it("validates empty params", () => {
      const result = listExperimentsSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    it("validates with status filter", () => {
      const result = listExperimentsSchema.safeParse({ status: "running" });
      expect(result.success).toBe(true);
    });
  });
});

describe("statistical Significance", () => {
  describe("calculateZTest", () => {
    it("returns 0 zScore for identical rates", () => {
      const { zScore } = calculateZTest(0.1, 1000, 0.1, 1000);
      expect(zScore).toBe(0);
    });

    it("returns pValue close to 1 for identical rates", () => {
      const { pValue } = calculateZTest(0.1, 1000, 0.1, 1000);
      expect(pValue).toBeCloseTo(1, 5);
    });

    it("detects significant difference", () => {
      const { pValue, zScore } = calculateZTest(0.05, 5000, 0.1, 5000);
      expect(Math.abs(zScore)).toBeGreaterThan(2);
      expect(pValue).toBeLessThan(0.05);
    });

    it("returns pValue=1 for zero sample sizes", () => {
      const { pValue, zScore } = calculateZTest(0.1, 0, 0.2, 100);
      expect(pValue).toBe(1);
      expect(zScore).toBe(0);
    });

    it("handles small differences with large samples", () => {
      const { pValue } = calculateZTest(0.1, 50_000, 0.11, 50_000);
      expect(pValue).toBeLessThan(0.05);
    });

    it("does not flag small differences with small samples", () => {
      const { pValue } = calculateZTest(0.1, 100, 0.15, 100);
      expect(pValue).toBeGreaterThan(0);
      expect(pValue).toBeLessThanOrEqual(1);
    });

    it("returns positive zScore when variant is better", () => {
      const { zScore } = calculateZTest(0.05, 1000, 0.1, 1000);
      expect(zScore).toBeGreaterThan(0);
    });

    it("returns negative zScore when control is better", () => {
      const { zScore } = calculateZTest(0.1, 1000, 0.05, 1000);
      expect(zScore).toBeLessThan(0);
    });
  });
});

function userIn(db: ReturnType<typeof createTestDb>, id = Bun.randomUUIDv7()) {
  db.insert(tables.user)
    .values({ id, name: "Test", email: `${id}@example.com` })
    .run();
  return id;
}

function experiment(status: "draft" | "running" = "running", key = "test-exp") {
  const db = createTestDb();
  createExperiment(db, { key, name: "Test Experiment", targetMetric: "conversion", variants: split() });
  db.update(tables.abExperiment).set({ status }).where(eq(tables.abExperiment.key, key)).run();
  return db;
}

async function idsOf(db: ReturnType<typeof createTestDb>) {
  const found = await getExperiment(db, "test-exp");
  const experimentId = found?.id ?? "";
  const variants = await getExperimentVariants(db, experimentId);
  return { experimentId, variantId: variants[0]?.id ?? "" };
}

async function namesFor(db: ReturnType<typeof createTestDb>, users: string[], key: string) {
  const names: (string | undefined)[] = [];
  for (const userId of users) names.push((await assignVariant(db, key, { userId }))?.variant?.name);
  return names;
}

describe("variant distribution", () => {
  it("distributes variants according to traffic percentage", async () => {
    const db = experiment();
    const users = Array.from({ length: 2000 }, (_, i) => userIn(db, `user-${i}`));
    const names = await namesFor(db, users, "test-exp");
    const control = names.filter((name) => name === "Control").length;
    expect(control).toBeGreaterThan(800);
    expect(control).toBeLessThan(1200);
  });

  it("keeps a user on the same variant", async () => {
    const db = experiment();
    const userId = userIn(db);
    const first = await assignVariant(db, "test-exp", { userId });
    const second = await assignVariant(db, "test-exp", { userId });
    expect(second?.variant?.id).toBe(first?.variant?.id ?? "");
    expect(db.select().from(tables.abAssignment).all()).toHaveLength(1);
  });

  it("splits the same users differently across experiments", async () => {
    const db = experiment("running", "checkout-flow");
    createExperiment(db, { key: "pricing-page", name: "B", targetMetric: "m", variants: split() });
    db.update(tables.abExperiment).set({ status: "running" }).run();
    const users = Array.from({ length: 40 }, (_, i) => userIn(db, `user-${i}`));
    expect(await namesFor(db, users, "checkout-flow")).not.toEqual(await namesFor(db, users, "pricing-page"));
  });
});

describe("ab-testing service", () => {
  describe("getExperiment", () => {
    it("returns experiment when found", async () => {
      expect((await getExperiment(experiment(), "test-exp"))?.key).toBe("test-exp");
    });

    it("returns null when not found", async () => {
      expect(await getExperiment(createTestDb(), "missing")).toBeNull();
    });
  });

  describe("createExperiment", () => {
    it("creates experiment and variants", async () => {
      const db = createTestDb();
      const result = createExperiment(db, { key: "new-exp", name: "New", targetMetric: "click", variants: split() });
      expect(result.key).toBe("new-exp");
      expect(await getExperimentVariants(db, result.id)).toHaveLength(2);
    });
  });

  describe("updateExperiment", () => {
    it("updates and returns key", async () => {
      const db = experiment();
      expect(await updateExperiment(db, "test-exp", { name: "Updated" })).toEqual({ key: "test-exp" });
      expect((await getExperiment(db, "test-exp"))?.name).toBe("Updated");
    });

    it("returns null when not found", async () => {
      expect(await updateExperiment(createTestDb(), "missing", { name: "X" })).toBeNull();
    });
  });

  describe("assignVariant", () => {
    it("returns null when experiment not found", async () => {
      expect(await assignVariant(createTestDb(), "missing", { userId: "user-1" })).toBeNull();
    });

    it("returns null when experiment is not running", async () => {
      expect(await assignVariant(experiment("draft"), "test-exp", { userId: "user-1" })).toBeNull();
    });

    it("returns null when no variants exist", async () => {
      const db = experiment();
      db.delete(tables.abVariant).run();
      expect(await assignVariant(db, "test-exp", { userId: userIn(db) })).toBeNull();
    });

    it("stores the assignment it returns", async () => {
      const db = experiment();
      const result = await assignVariant(db, "test-exp", { userId: userIn(db) });
      const stored = db.select().from(tables.abAssignment).get();
      expect(stored?.variantId).toBe(result?.variant?.id ?? "");
    });
  });

  describe("recordEvent", () => {
    it("inserts event record", async () => {
      const db = experiment();
      await recordEvent(db, { eventName: "purchase", eventType: "conversion", ...(await idsOf(db)) });
      expect(db.select().from(tables.abEvent).all()).toMatchObject([{ eventName: "purchase" }]);
    });
  });

  describe("getExperimentResults", () => {
    it("returns empty array when experiment not found", async () => {
      expect(await getExperimentResults(createTestDb(), "missing")).toEqual([]);
    });

    it("computes a conversion rate for each variant", async () => {
      const db = experiment();
      const ids = await idsOf(db);
      for (const eventType of ["exposure", "exposure", "conversion"]) {
        await recordEvent(db, { eventName: eventType, eventType, ...ids });
      }
      const results = await getExperimentResults(db, "test-exp");
      expect(results.map((result) => result.name).toSorted()).toEqual(["Control", "Variant"]);
      expect(results.find((result) => result.variantId === ids.variantId)).toMatchObject({
        exposureCount: 2,
        conversions: 1,
        conversionRate: 0.5,
      });
      expect(results.filter((result) => result.isControl)).toHaveLength(1);
    });
  });

  describe("deleteExperiment", () => {
    it("removes the experiment and its variants", async () => {
      const db = experiment();
      await deleteExperiment(db, "test-exp");
      expect(await getExperiment(db, "test-exp")).toBeNull();
      expect(db.select().from(tables.abVariant).all()).toHaveLength(0);
    });
  });
});
