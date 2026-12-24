import { featureFlag } from "#lib/server/db/tables/index.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { uuid } from "#lib/server/uuid.ts";
import { and, desc, eq, sql } from "drizzle-orm";

export interface FlagEvaluationContext {
  environment?: string;
  userId?: string;
}

export async function listFeatureFlags(db: Db, options?: { enabled?: boolean; environment?: string }) {
  const conditions = [];
  if (options?.enabled !== undefined) {
    conditions.push(eq(featureFlag.enabled, options.enabled));
  }
  if (options?.environment) {
    conditions.push(sql`(${featureFlag.environment} = ${options.environment} OR ${featureFlag.environment} IS NULL)`);
  }

  if (conditions.length > 0) {
    return db
      .select()
      .from(featureFlag)
      .where(and(...conditions))
      .orderBy(desc(featureFlag.createdAt));
  }

  return db.select().from(featureFlag).orderBy(desc(featureFlag.createdAt));
}

export async function getFeatureFlag(db: Db, key: string) {
  const rows = await db.select().from(featureFlag).where(eq(featureFlag.key, key));
  return (rows[0] as Record<string, unknown> | undefined) ?? null;
}

export async function createFeatureFlag(
  db: Db,
  input: {
    cohortRules?: Record<string, unknown>;
    dependencies?: string[];
    description?: string;
    enabled?: boolean;
    environment?: string;
    key: string;
    killSwitch?: boolean;
    name: string;
    rolloutPercentage?: number;
  },
) {
  const id = uuid();

  await db.insert(featureFlag).values({
    cohortRules: input.cohortRules ?? {},
    createdAt: new Date(),
    dependencies: input.dependencies ?? [],
    description: input.description ?? null,
    enabled: input.enabled ?? false,
    environment: input.environment ?? null,
    id,
    key: input.key,
    killSwitch: input.killSwitch ?? false,
    name: input.name,
    rolloutPercentage: input.rolloutPercentage ?? 0,
    updatedAt: new Date(),
  });

  return { id, key: input.key };
}

export async function updateFeatureFlag(
  db: Db,
  key: string,
  input: {
    cohortRules?: Record<string, unknown>;
    dependencies?: string[];
    description?: string;
    enabled?: boolean;
    environment?: string;
    killSwitch?: boolean;
    name?: string;
    rolloutPercentage?: number;
  },
) {
  const existing = await getFeatureFlag(db, key);
  if (!existing) return null;

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (input.name !== undefined) updates.name = input.name;
  if (input.description !== undefined) updates.description = input.description;
  if (input.enabled !== undefined) updates.enabled = input.enabled;
  if (input.killSwitch !== undefined) updates.killSwitch = input.killSwitch;
  if (input.rolloutPercentage !== undefined) updates.rolloutPercentage = input.rolloutPercentage;
  if (input.cohortRules !== undefined) updates.cohortRules = input.cohortRules;
  if (input.dependencies !== undefined) updates.dependencies = input.dependencies;
  if (input.environment !== undefined) updates.environment = input.environment;

  await db.update(featureFlag).set(updates).where(eq(featureFlag.key, key));
  return { key };
}

export async function deleteFeatureFlag(db: Db, key: string) {
  await db.delete(featureFlag).where(eq(featureFlag.key, key));
}

export async function toggleFeatureFlag(db: Db, key: string, enabled: boolean) {
  const existing = await getFeatureFlag(db, key);
  if (!existing) return null;

  await db
    .update(featureFlag)
    .set({ enabled, killSwitch: false, updatedAt: new Date() })
    .where(eq(featureFlag.key, key));

  return { enabled, key };
}

export async function activateKillSwitch(db: Db, key: string) {
  const existing = await getFeatureFlag(db, key);
  if (!existing) return null;

  await db
    .update(featureFlag)
    .set({ enabled: false, killSwitch: true, updatedAt: new Date() })
    .where(eq(featureFlag.key, key));

  return { key, killSwitch: true };
}

type Flag = NonNullable<Awaited<ReturnType<typeof getFeatureFlag>>>;

function isOff(flag: Flag, context?: FlagEvaluationContext): boolean {
  if (flag.killSwitch || !flag.enabled) return true;
  return Boolean(flag.environment && context?.environment && flag.environment !== context.environment);
}

function inRollout(percentage: number, key: string, userId?: string): boolean {
  if (percentage >= 100) return true;
  if (percentage <= 0) return false;
  if (userId) return simpleHash(userId + key) % 100 < percentage;
  return Math.random() * 100 < percentage;
}

export async function evaluateFeatureFlag(
  db: Db,
  key: string,
  context?: FlagEvaluationContext,
  ancestors: ReadonlySet<string> = new Set(),
): Promise<boolean> {
  if (ancestors.has(key)) return false;

  const flag = await getFeatureFlag(db, key);
  if (!flag || isOff(flag, context)) return false;

  const dependencies = (flag.dependencies as string[] | null | undefined) ?? [];
  const path = new Set([...ancestors, key]);
  const met = await Promise.all(dependencies.map((dependency) => evaluateFeatureFlag(db, dependency, context, path)));
  if (!met.every(Boolean)) return false;

  return inRollout((flag.rolloutPercentage as number | null | undefined) ?? 0, key, context?.userId);
}

function simpleHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash + char) | 0;
  }
  return Math.abs(hash);
}

export async function evaluateMultipleFlags(
  db: Db,
  keys: string[],
  context?: FlagEvaluationContext,
): Promise<Record<string, boolean>> {
  const results = await Promise.all(
    keys.map(async (key) => [key, await evaluateFeatureFlag(db, key, context)] as const),
  );
  return Object.fromEntries(results);
}
