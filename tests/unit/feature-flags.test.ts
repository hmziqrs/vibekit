import { beforeEach, describe, expect, it } from "bun:test";

import type { Db } from "#lib/server/db/client.server.ts";
import { featureFlag } from "#lib/server/db/tables/index.ts";
import {
  createFeatureFlag,
  evaluateFeatureFlag,
  evaluateMultipleFlags,
} from "#lib/domains/feature-flags/flags.server.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

let db: Db;
let remove: () => void;

beforeEach(() => {
  remove?.();
  ({ db, remove } = temporaryDatabase());
});

type Seed = Partial<typeof featureFlag.$inferInsert> & { key: string };

async function seedFlags(flags: Seed[]) {
  for (const { key, ...flag } of flags) {
    await createFeatureFlag(db, { key, name: key });
    db.update(featureFlag).set(flag).run();
  }
}

describe("feature-flag service module", () => {
  it("creates a flag that is off until enabled", async () => {
    await createFeatureFlag(db, { key: "new-flag", name: "New" });
    expect(await evaluateFeatureFlag(db, "new-flag")).toBe(false);
  });
});

describe("evaluateFeatureFlag", () => {
  it("returns false when flag does not exist", async () => {
    await seedFlags([]);
    const result = await evaluateFeatureFlag(db, "nonexistent");
    expect(result).toBe(false);
  });

  it("returns false when kill switch is active", async () => {
    await seedFlags([
      {
        enabled: true,
        killSwitch: true,
        key: "test-flag",
        rolloutPercentage: 100,
      },
    ]);
    const result = await evaluateFeatureFlag(db, "test-flag");
    expect(result).toBe(false);
  });

  it("returns false when flag is disabled", async () => {
    await seedFlags([
      {
        enabled: false,
        killSwitch: false,
        key: "test-flag",
        rolloutPercentage: 100,
      },
    ]);
    const result = await evaluateFeatureFlag(db, "test-flag");
    expect(result).toBe(false);
  });

  it("returns true when flag is enabled with 100% rollout", async () => {
    await seedFlags([
      {
        enabled: true,
        killSwitch: false,
        key: "test-flag",
        rolloutPercentage: 100,
      },
    ]);
    const result = await evaluateFeatureFlag(db, "test-flag");
    expect(result).toBe(true);
  });

  it("returns false when rollout percentage is 0", async () => {
    await seedFlags([
      {
        enabled: true,
        killSwitch: false,
        key: "test-flag",
        rolloutPercentage: 0,
      },
    ]);
    const result = await evaluateFeatureFlag(db, "test-flag");
    expect(result).toBe(false);
  });

  it("returns false when environment does not match", async () => {
    await seedFlags([
      {
        enabled: true,
        environment: "production",
        killSwitch: false,
        key: "test-flag",
        rolloutPercentage: 100,
      },
    ]);
    const result = await evaluateFeatureFlag(db, "test-flag", { environment: "staging" });
    expect(result).toBe(false);
  });

  it("passes when flag environment is null (all environments)", async () => {
    await seedFlags([
      {
        enabled: true,
        environment: null,
        killSwitch: false,
        key: "test-flag",
        rolloutPercentage: 100,
      },
    ]);
    const result = await evaluateFeatureFlag(db, "test-flag", { environment: "staging" });
    expect(result).toBe(true);
  });

  it("uses deterministic hashing for same user+key", async () => {
    await seedFlags([
      {
        enabled: true,
        killSwitch: false,
        key: "test-flag",
        rolloutPercentage: 50,
      },
    ]);

    const first = await evaluateFeatureFlag(db, "test-flag", { userId: "user-123" });
    const second = await evaluateFeatureFlag(db, "test-flag", { userId: "user-123" });
    expect(first).toBe(second);
  });

  it("produces varied results across different users with 50% rollout", async () => {
    await seedFlags([
      {
        enabled: true,
        killSwitch: false,
        key: "test-flag",
        rolloutPercentage: 50,
      },
    ]);

    const results = new Set<boolean>();
    for (let i = 0; i < 20; i++) {
      results.add(await evaluateFeatureFlag(db, "test-flag", { userId: `user-${i}` }));
    }
    expect(results.size).toBeGreaterThan(1);
  });
});

describe("evaluateMultipleFlags", () => {
  it("returns all false for non-existent flags", async () => {
    await seedFlags([]);
    const result = await evaluateMultipleFlags(db, ["a", "b", "c"]);
    expect(result).toStrictEqual({ a: false, b: false, c: false });
  });

  it("returns empty object for empty keys", async () => {
    await seedFlags([]);
    const result = await evaluateMultipleFlags(db, []);
    expect(result).toStrictEqual({});
  });
});

describe("FlagEvaluationContext type", () => {
  it("accepts environment and userId", async () => {
    await seedFlags([
      {
        enabled: true,
        killSwitch: false,
        key: "test-flag",
        rolloutPercentage: 100,
      },
    ]);
    const result = await evaluateFeatureFlag(db, "test-flag", {
      environment: "production",
      userId: "user-1",
    });
    expect(typeof result).toBe("boolean");
  });

  it("accepts empty context", async () => {
    await seedFlags([
      {
        enabled: true,
        killSwitch: false,
        key: "test-flag",
        rolloutPercentage: 100,
      },
    ]);
    const result = await evaluateFeatureFlag(db, "test-flag", {});
    expect(result).toBe(true);
  });

  it("accepts no context", async () => {
    await seedFlags([
      {
        enabled: true,
        killSwitch: false,
        key: "test-flag",
        rolloutPercentage: 100,
      },
    ]);
    const result = await evaluateFeatureFlag(db, "test-flag");
    expect(result).toBe(true);
  });
});

describe("flag evaluation priority", () => {
  it("kill switch takes priority over enabled", async () => {
    await seedFlags([
      {
        enabled: true,
        killSwitch: true,
        key: "test-flag",
        rolloutPercentage: 100,
      },
    ]);
    const result = await evaluateFeatureFlag(db, "test-flag");
    expect(result).toBe(false);
  });

  it("disabled takes priority over rollout", async () => {
    await seedFlags([
      {
        enabled: false,
        killSwitch: false,
        key: "test-flag",
        rolloutPercentage: 100,
      },
    ]);
    const result = await evaluateFeatureFlag(db, "test-flag");
    expect(result).toBe(false);
  });

  it("environment mismatch blocks evaluation", async () => {
    await seedFlags([
      {
        enabled: true,
        environment: "production",
        killSwitch: false,
        key: "test-flag",
        rolloutPercentage: 100,
      },
    ]);
    const result = await evaluateFeatureFlag(db, "test-flag", { environment: "development" });
    expect(result).toBe(false);
  });
});
