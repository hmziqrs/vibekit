import type { z } from "zod/v4";

import {
  assignVariant,
  createExperiment,
  deleteExperiment,
  getExperiment,
  getExperimentVariants,
  recordEvent,
  updateExperiment,
} from "#lib/server/ab-testing.ts";
import { writeAuditLog } from "#lib/server/audit.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { ConflictError, NotFoundError } from "#lib/server/errors.ts";

import type { createExperimentSchema, recordEventSchema, updateExperimentSchema } from "./contract.ts";

export { getExperimentResults, listExperiments } from "#lib/server/ab-testing.ts";

function audit(db: Db, actorId: string, action: string, key: string, metadata?: unknown) {
  return writeAuditLog(db, {
    action: `experiment.${action}`,
    entityId: key,
    entityType: "ab_experiment",
    metadata,
    userId: actorId,
  });
}

function isDuplicate(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.message.includes("UNIQUE constraint") || isDuplicate(error.cause);
}

export async function experimentWithVariants(db: Db, key: string) {
  const experiment = await getExperiment(db, key);
  if (!experiment) throw new NotFoundError();
  return { ...experiment, variants: await getExperimentVariants(db, experiment.id) };
}

export async function assignUser(db: Db, key: string, input: { sessionId?: string | undefined; userId: string }) {
  const result = await assignVariant(db, key, {
    userId: input.userId,
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
  });
  if (!result?.variant) throw new NotFoundError();
  const { id, isControl, name, payload } = result.variant;
  return { experiment: { key: result.experiment.key }, variant: { id, isControl, name, payload } };
}

export async function recordUserEvent(db: Db, key: string, userId: string, input: z.infer<typeof recordEventSchema>) {
  const experiment = await getExperiment(db, key);
  if (!experiment) throw new NotFoundError();
  const { variant } = await assignUser(db, key, { sessionId: input.sessionId, userId });
  await recordEvent(db, { ...input, experimentId: experiment.id, userId, variantId: variant.id });
  return { recorded: true };
}

export async function createAudited(db: Db, actorId: string, input: z.infer<typeof createExperimentSchema>) {
  try {
    const experiment = createExperiment(db, input);
    await audit(db, actorId, "create", input.key);
    return experiment;
  } catch (error) {
    if (isDuplicate(error)) throw new ConflictError("An experiment with this key already exists");
    throw error;
  }
}

export async function updateAudited(
  db: Db,
  actorId: string,
  key: string,
  input: z.infer<typeof updateExperimentSchema>,
) {
  const { endDate, startDate, ...rest } = input;
  const result = await updateExperiment(db, key, {
    ...rest,
    ...(endDate ? { endDate: new Date(endDate) } : {}),
    ...(startDate ? { startDate: new Date(startDate) } : {}),
  });
  if (!result) throw new NotFoundError();
  await audit(db, actorId, "update", key, input);
  return result;
}

export async function deleteAudited(db: Db, actorId: string, key: string) {
  if (!(await getExperiment(db, key))) throw new NotFoundError();
  await deleteExperiment(db, key);
  await audit(db, actorId, "delete", key);
  return { deleted: true, key };
}
