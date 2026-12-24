import { abAssignment, abEvent, abExperiment, abVariant } from "#lib/server/db/tables/index.ts";
import { transact, type Db } from "#lib/server/db/client.server.ts";
import { BadRequestError } from "#lib/server/errors.ts";
import { variantSplitProblem } from "#lib/validators/ab-testing.ts";
import { uuid } from "#lib/server/uuid.ts";
import { and, desc, eq } from "drizzle-orm";

export interface ExperimentResult {
  conversions: number;
  conversionRate: number;
  exposureCount: number;
  isControl: boolean;
  isWinner: boolean;
  name: string;
  pValue: number | null;
  variantId: string;
  zScore: number | null;
}

export async function listExperiments(db: Db, options?: { status?: string }) {
  const conditions = [];
  if (options?.status) {
    conditions.push(
      eq(abExperiment.status, options.status as "draft" | "running" | "paused" | "completed" | "archived"),
    );
  }
  if (conditions.length > 0) {
    return db
      .select()
      .from(abExperiment)
      .where(and(...conditions))
      .orderBy(desc(abExperiment.createdAt))
      .limit(200);
  }
  return db.select().from(abExperiment).orderBy(desc(abExperiment.createdAt)).limit(200);
}

export async function getExperiment(db: Db, key: string) {
  const rows = await db.select().from(abExperiment).where(eq(abExperiment.key, key));
  return rows[0] ?? null;
}

export function createExperiment(
  db: Db,
  input: {
    description?: string;
    key: string;
    name: string;
    targetMetric: string;
    variants: {
      description?: string;
      isControl?: boolean;
      name: string;
      payload?: Record<string, unknown>;
      trafficPercentage: number;
    }[];
  },
) {
  const problem = variantSplitProblem(input.variants);
  if (problem) throw new BadRequestError(problem);

  const id = uuid();
  const variants = input.variants.map((variant) => ({
    description: variant.description ?? null,
    experimentId: id,
    id: uuid(),
    isControl: variant.isControl ?? false,
    name: variant.name,
    payload: variant.payload ?? {},
    trafficPercentage: variant.trafficPercentage,
  }));

  transact(db, (tx) => {
    tx.insert(abExperiment)
      .values({
        description: input.description ?? null,
        id,
        key: input.key,
        name: input.name,
        targetMetric: input.targetMetric,
      })
      .run();
    tx.insert(abVariant).values(variants).run();
  });

  return { id, key: input.key };
}

export async function updateExperiment(
  db: Db,
  key: string,
  input: {
    description?: string;
    endDate?: Date;
    name?: string;
    startDate?: Date;
    status?: string;
    winningVariantId?: string | null;
  },
) {
  const existing = await getExperiment(db, key);
  if (!existing) return null;

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (input.name !== undefined) updates.name = input.name;
  if (input.description !== undefined) updates.description = input.description;
  if (input.status !== undefined) updates.status = input.status;
  if (input.startDate !== undefined) updates.startDate = input.startDate;
  if (input.endDate !== undefined) updates.endDate = input.endDate;
  if (input.winningVariantId !== undefined) updates.winningVariantId = input.winningVariantId;

  await db.update(abExperiment).set(updates).where(eq(abExperiment.key, key));
  return { key };
}

export async function deleteExperiment(db: Db, key: string) {
  await db.delete(abExperiment).where(eq(abExperiment.key, key));
}

export async function getExperimentVariants(db: Db, experimentId: string) {
  return db.select().from(abVariant).where(eq(abVariant.experimentId, experimentId));
}

type Variant = typeof abVariant.$inferSelect;

async function findAssignment(db: Db, experimentId: string, input: { sessionId?: string; userId?: string }) {
  const conditions = [eq(abAssignment.experimentId, experimentId)];
  if (input.userId) conditions.push(eq(abAssignment.userId, input.userId));
  else if (input.sessionId) conditions.push(eq(abAssignment.sessionId, input.sessionId));
  const rows = await db
    .select()
    .from(abAssignment)
    .where(and(...conditions))
    .limit(1);
  return rows[0];
}

function pickVariant(variants: Variant[], seed: string): Variant | undefined {
  const bucket = simpleHash(seed) % 100;
  let cumulative = 0;
  const selected = variants.find((variant) => {
    cumulative += variant.trafficPercentage;
    return bucket < cumulative;
  });
  return selected ?? variants.at(-1);
}

export async function assignVariant(db: Db, experimentKey: string, input: { sessionId?: string; userId?: string }) {
  const experiment = await getExperiment(db, experimentKey);
  if (experiment?.status !== "running") return null;

  const experimentId = experiment.id;
  const assignment = await findAssignment(db, experimentId, input);
  const variants = await getExperimentVariants(db, experimentId);

  if (assignment) {
    const variant = variants.find((v) => v.id === assignment.variantId);
    return { assignment, experiment, variant: variant ?? null };
  }

  const selected = pickVariant(variants, (input.userId ?? input.sessionId ?? "random") + experimentKey);
  if (!selected) return null;

  const assignmentId = uuid();
  await db.insert(abAssignment).values({
    assignedAt: new Date(),
    experimentId,
    id: assignmentId,
    sessionId: input.sessionId ?? null,
    userId: input.userId ?? null,
    variantId: selected.id,
  });

  return { assignment: { id: assignmentId, variantId: selected.id }, experiment, variant: selected };
}

export async function recordEvent(
  db: Db,
  input: {
    eventName: string;
    eventType: string;
    eventValue?: number;
    experimentId: string;
    metadata?: Record<string, unknown>;
    sessionId?: string;
    userId?: string;
    variantId: string;
  },
) {
  await db.insert(abEvent).values({
    createdAt: new Date(),
    eventName: input.eventName,
    eventType: input.eventType,
    eventValue: input.eventValue ?? null,
    experimentId: input.experimentId,
    id: uuid(),
    metadata: input.metadata ?? {},
    sessionId: input.sessionId ?? null,
    userId: input.userId ?? null,
    variantId: input.variantId,
  });
}

function countEvents(db: Db, experimentId: string, variantId: string, eventType: string) {
  return db
    .select()
    .from(abEvent)
    .where(
      and(eq(abEvent.experimentId, experimentId), eq(abEvent.variantId, variantId), eq(abEvent.eventType, eventType)),
    );
}

async function variantResult(db: Db, variant: Variant, winnerId: string | null): Promise<ExperimentResult> {
  const [exposures, conversionRows] = await Promise.all([
    countEvents(db, variant.experimentId, variant.id, "exposure"),
    countEvents(db, variant.experimentId, variant.id, "conversion"),
  ]);
  const exposureCount = exposures.length;
  const conversions = conversionRows.length;
  return {
    conversionRate: exposureCount > 0 ? conversions / exposureCount : 0,
    conversions,
    exposureCount,
    isControl: variant.isControl,
    isWinner: winnerId === variant.id,
    name: variant.name,
    pValue: null,
    variantId: variant.id,
    zScore: null,
  };
}

function addSignificance(results: ExperimentResult[]): void {
  const control = results.find((r) => r.isControl);
  if (!control || control.exposureCount === 0) return;
  for (const result of results.filter((r) => !r.isControl && r.exposureCount > 0)) {
    const { pValue, zScore } = calculateZTest(
      control.conversionRate,
      control.exposureCount,
      result.conversionRate,
      result.exposureCount,
    );
    result.zScore = zScore;
    result.pValue = pValue;
  }
}

export async function getExperimentResults(db: Db, experimentKey: string): Promise<ExperimentResult[]> {
  const experiment = await getExperiment(db, experimentKey);
  if (!experiment) return [];

  const variants = await getExperimentVariants(db, experiment.id);
  const results = await Promise.all(
    variants.map((variant) =>
      variantResult(db, { ...variant, experimentId: experiment.id }, experiment.winningVariantId),
    ),
  );
  addSignificance(results);
  return results;
}

export function calculateZTest(p1: number, n1: number, p2: number, n2: number): { pValue: number; zScore: number } {
  if (n1 === 0 || n2 === 0) return { pValue: 1, zScore: 0 };

  const pooled = (p1 * n1 + p2 * n2) / (n1 + n2);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  if (se === 0) return { pValue: 1, zScore: 0 };

  const zScore = (p2 - p1) / se;
  const pValue = twoTailedNormalP(Math.abs(zScore));
  return { pValue, zScore };
}

function twoTailedNormalP(z: number): number {
  return 2 * (1 - normalCDF(z));
}

function normalCDF(z: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.sqrt(2);

  const t = 1 / (1 + p * x);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);

  return 0.5 * (1 + sign * y);
}

function simpleHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash + char) | 0;
  }
  return Math.abs(hash);
}
