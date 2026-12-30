import { beforeEach, describe, expect, it } from "bun:test";

import type { Db } from "#lib/server/db/client.server.ts";
import { featureFlag } from "#lib/server/db/tables/index.ts";
import {
  activateKillSwitch,
  createFeatureFlag,
  evaluateFeatureFlag,
  evaluateMultipleFlags,
  getFeatureFlag,
  toggleFeatureFlag,
  updateFeatureFlag,
} from "#lib/domains/feature-flags/flags.server.ts";
import {
  createFeatureFlagSchema,
  evaluateFlagSchema,
  evaluateMultipleFlagsSchema,
  listFeatureFlagsSchema,
  toggleFeatureFlagSchema,
  updateFeatureFlagSchema,
} from "#lib/domains/feature-flags/contract.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

let db: Db;
let remove: () => void;

beforeEach(() => {
  remove?.();
  ({ db, remove } = temporaryDatabase());
});

function seed(overrides: Partial<typeof featureFlag.$inferInsert> = {}) {
  db.insert(featureFlag)
    .values({
      id: overrides.key ?? "flag-1",
      key: "test-flag",
      name: "Test Flag",
      enabled: true,
      rolloutPercentage: 100,
      ...overrides,
    })
    .run();
}

describe("feature Flag Validators", () => {
  describe("createFeatureFlagSchema", () => {
    it("validates a valid flag creation", () => {
      const result = createFeatureFlagSchema.safeParse({
        key: "new-dashboard",
        name: "New Dashboard",
      });
      expect(result.success).toBe(true);
    });

    it("validates with all optional fields", () => {
      const result = createFeatureFlagSchema.safeParse({
        cohortRules: { beta: true },
        dependencies: ["core-feature"],
        description: "A new dashboard",
        enabled: true,
        environment: "production",
        key: "new-dashboard",
        killSwitch: false,
        name: "New Dashboard",
        rolloutPercentage: 50,
      });
      expect(result.success).toBe(true);
    });

    it("rejects empty key", () => {
      const result = createFeatureFlagSchema.safeParse({
        key: "",
        name: "Test",
      });
      expect(result.success).toBe(false);
    });

    it("rejects missing name", () => {
      const result = createFeatureFlagSchema.safeParse({
        key: "test-flag",
      });
      expect(result.success).toBe(false);
    });

    it("rejects key over 100 chars", () => {
      const result = createFeatureFlagSchema.safeParse({
        key: "a".repeat(101),
        name: "Test",
      });
      expect(result.success).toBe(false);
    });

    it("rejects invalid environment", () => {
      const result = createFeatureFlagSchema.safeParse({
        environment: "invalid",
        key: "test",
        name: "Test",
      });
      expect(result.success).toBe(false);
    });

    it("rejects rollout percentage over 100", () => {
      const result = createFeatureFlagSchema.safeParse({
        key: "test",
        name: "Test",
        rolloutPercentage: 101,
      });
      expect(result.success).toBe(false);
    });

    it("rejects negative rollout percentage", () => {
      const result = createFeatureFlagSchema.safeParse({
        key: "test",
        name: "Test",
        rolloutPercentage: -1,
      });
      expect(result.success).toBe(false);
    });

    it("trims whitespace from key and name", () => {
      const result = createFeatureFlagSchema.safeParse({
        key: "  test-flag  ",
        name: "  Test Flag  ",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.key).toBe("test-flag");
        expect(result.data.name).toBe("Test Flag");
      }
    });
  });

  describe("updateFeatureFlagSchema", () => {
    it("validates partial update", () => {
      const result = updateFeatureFlagSchema.safeParse({
        name: "Updated Name",
      });
      expect(result.success).toBe(true);
    });

    it("validates updating only rollout percentage", () => {
      const result = updateFeatureFlagSchema.safeParse({
        rolloutPercentage: 75,
      });
      expect(result.success).toBe(true);
    });

    it("validates empty update", () => {
      const result = updateFeatureFlagSchema.safeParse({});
      expect(result.success).toBe(true);
    });
  });

  describe("toggleFeatureFlagSchema", () => {
    it("validates enable", () => {
      const result = toggleFeatureFlagSchema.safeParse({ enabled: true });
      expect(result.success).toBe(true);
    });

    it("validates disable", () => {
      const result = toggleFeatureFlagSchema.safeParse({ enabled: false });
      expect(result.success).toBe(true);
    });

    it("rejects missing enabled", () => {
      const result = toggleFeatureFlagSchema.safeParse({});
      expect(result.success).toBe(false);
    });
  });

  describe("evaluateFlagSchema", () => {
    it("validates without context", () => {
      const result = evaluateFlagSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    it("validates with context", () => {
      const result = evaluateFlagSchema.safeParse({
        context: { environment: "production", userId: "user-123" },
      });
      expect(result.success).toBe(true);
    });
  });

  describe("evaluateMultipleFlagsSchema", () => {
    it("validates with keys", () => {
      const result = evaluateMultipleFlagsSchema.safeParse({
        keys: ["flag-a", "flag-b"],
      });
      expect(result.success).toBe(true);
    });

    it("rejects empty keys array", () => {
      const result = evaluateMultipleFlagsSchema.safeParse({
        keys: [],
      });
      expect(result.success).toBe(false);
    });

    it("rejects more than 50 keys", () => {
      const result = evaluateMultipleFlagsSchema.safeParse({
        keys: Array.from({ length: 51 }, (_, i) => `flag-${i}`),
      });
      expect(result.success).toBe(false);
    });
  });

  describe("listFeatureFlagsSchema", () => {
    it("validates empty params", () => {
      const result = listFeatureFlagsSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    it("transforms string enabled to boolean", () => {
      const result = listFeatureFlagsSchema.safeParse({ enabled: "true" });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.enabled).toBe(true);
      }
    });

    it('transforms "false" to false', () => {
      const result = listFeatureFlagsSchema.safeParse({ enabled: "false" });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.enabled).toBe(false);
      }
    });
  });
});

describe("percentage rollout", () => {
  const sample = async (count: number) => {
    const results: boolean[] = [];
    for (let index = 0; index < count; index++) {
      results.push(await evaluateFeatureFlag(db, "test-flag", { userId: `user-${index}` }));
    }
    return results;
  };

  it("produces deterministic results", async () => {
    seed({ rolloutPercentage: 50 });
    expect(await sample(50)).toEqual(await sample(50));
  });

  it("produces different results for different users", async () => {
    seed({ rolloutPercentage: 50 });
    expect(new Set(await sample(50)).size).toBe(2);
  });

  it("distributes reasonably across percentage range", async () => {
    seed({ rolloutPercentage: 50 });
    const on = (await sample(1000)).filter(Boolean).length;
    expect(on).toBeGreaterThan(400);
    expect(on).toBeLessThan(600);
  });
});

describe("kill switch override", () => {
  it("returns false for an enabled flag at 100% whose kill switch is on", async () => {
    seed();
    expect(await evaluateFeatureFlag(db, "test-flag")).toBe(true);
    await activateKillSwitch(db, "test-flag");
    expect(await evaluateFeatureFlag(db, "test-flag")).toBe(false);
  });
});

describe("feature-flags service", () => {
  describe("getFeatureFlag", () => {
    it("returns flag when found", async () => {
      seed({ key: "my-flag" });
      const flag = await getFeatureFlag(db, "my-flag");
      expect(flag).not.toBeNull();
      expect(flag?.key).toBe("my-flag");
    });

    it("returns null when not found", async () => {
      expect(await getFeatureFlag(db, "nonexistent")).toBeNull();
    });
  });

  describe("createFeatureFlag", () => {
    it("inserts with defaults and returns id+key", async () => {
      const result = await createFeatureFlag(db, { key: "new-flag", name: "New Flag" });
      expect(result.key).toBe("new-flag");
      expect(result.id).toBeDefined();
    });
  });

  describe("updateFeatureFlag", () => {
    it("returns key on success", async () => {
      seed({});
      expect(await updateFeatureFlag(db, "test-flag", { name: "Updated" })).toEqual({
        key: "test-flag",
      });
    });

    it("returns null when not found", async () => {
      expect(await updateFeatureFlag(db, "missing", { name: "X" })).toBeNull();
    });
  });

  describe("toggleFeatureFlag", () => {
    it("enables flag and clears kill switch", async () => {
      seed({ killSwitch: true });
      const result = await toggleFeatureFlag(db, "test-flag", true);
      expect(result).toEqual({ enabled: true, key: "test-flag" });
      expect(await getFeatureFlag(db, "test-flag")).toMatchObject({ enabled: true, killSwitch: false });
    });

    it("returns null when not found", async () => {
      expect(await toggleFeatureFlag(db, "missing", true)).toBeNull();
    });
  });

  describe("activateKillSwitch", () => {
    it("disables flag and sets kill switch", async () => {
      seed({});
      const result = await activateKillSwitch(db, "test-flag");
      expect(result).toEqual({ key: "test-flag", killSwitch: true });
      expect(await getFeatureFlag(db, "test-flag")).toMatchObject({ enabled: false, killSwitch: true });
    });
  });

  describe("evaluateFeatureFlag", () => {
    it("returns false when flag not found", async () => {
      expect(await evaluateFeatureFlag(db, "missing")).toBe(false);
    });

    it("returns false when kill switch is active", async () => {
      seed({ killSwitch: true, enabled: true });
      expect(await evaluateFeatureFlag(db, "test-flag")).toBe(false);
    });

    it("returns false when flag is disabled", async () => {
      seed({ enabled: false });
      expect(await evaluateFeatureFlag(db, "test-flag")).toBe(false);
    });

    it("returns true when enabled with 100% rollout", async () => {
      seed({ enabled: true, rolloutPercentage: 100 });
      expect(await evaluateFeatureFlag(db, "test-flag")).toBe(true);
    });

    it("returns false when rollout is 0%", async () => {
      seed({ enabled: true, rolloutPercentage: 0 });
      expect(await evaluateFeatureFlag(db, "test-flag")).toBe(false);
    });

    it("returns false when environment does not match", async () => {
      seed({ enabled: true, environment: "production", rolloutPercentage: 100 });
      expect(await evaluateFeatureFlag(db, "test-flag", { environment: "staging" })).toBe(false);
    });

    it("returns true when environment matches", async () => {
      seed({ enabled: true, environment: "production", rolloutPercentage: 100 });
      expect(await evaluateFeatureFlag(db, "test-flag", { environment: "production" })).toBe(true);
    });

    it("deterministic rollout for same userId", async () => {
      seed({ enabled: true, rolloutPercentage: 50 });
      const a = await evaluateFeatureFlag(db, "test-flag", { userId: "user-123" });
      const b = await evaluateFeatureFlag(db, "test-flag", { userId: "user-123" });
      expect(a).toBe(b);
    });

    it("returns false when dependency evaluates to false", async () => {
      seed({ enabled: false, key: "dep-flag" });
      seed({ dependencies: ["dep-flag"] });
      expect(await evaluateFeatureFlag(db, "test-flag")).toBe(false);
    });
  });

  describe("evaluateMultipleFlags", () => {
    it("evaluates multiple flags independently", async () => {
      seed({ key: "flag-a" });
      seed({ enabled: false, key: "flag-b" });
      expect(await evaluateMultipleFlags(db, ["flag-a", "flag-b"])).toEqual({ "flag-a": true, "flag-b": false });
    });
  });
});
