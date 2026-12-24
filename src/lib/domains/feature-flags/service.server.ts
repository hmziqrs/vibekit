import type { z } from "zod/v4";

import { writeAuditLog } from "#lib/server/audit.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { ConflictError, NotFoundError } from "#lib/server/errors.ts";
import {
  activateKillSwitch,
  createFeatureFlag,
  deleteFeatureFlag,
  getFeatureFlag,
  toggleFeatureFlag,
  updateFeatureFlag,
} from "#lib/server/feature-flags.ts";

import type { createFeatureFlagSchema, updateFeatureFlagSchema } from "./contract.ts";

export {
  evaluateFeatureFlag,
  evaluateMultipleFlags,
  getFeatureFlag,
  listFeatureFlags,
} from "#lib/server/feature-flags.ts";

function audit(db: Db, actorId: string, action: string, key: string, metadata?: unknown) {
  return writeAuditLog(db, {
    action: `feature_flag.${action}`,
    entityId: key,
    entityType: "feature_flag",
    metadata,
    userId: actorId,
  });
}

function isDuplicate(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.message.includes("UNIQUE constraint") || isDuplicate(error.cause);
}

export async function createFlag(db: Db, actorId: string, input: z.infer<typeof createFeatureFlagSchema>) {
  try {
    const flag = await createFeatureFlag(db, input);
    await audit(db, actorId, "create", input.key);
    return flag;
  } catch (error) {
    if (isDuplicate(error)) throw new ConflictError("A feature flag with this key already exists");
    throw error;
  }
}

export async function updateFlag(db: Db, actorId: string, key: string, input: z.infer<typeof updateFeatureFlagSchema>) {
  const flag = await updateFeatureFlag(db, key, input);
  if (!flag) throw new NotFoundError();
  await audit(db, actorId, "update", key, input);
  return flag;
}

export async function deleteFlag(db: Db, actorId: string, key: string) {
  if (!(await getFeatureFlag(db, key))) throw new NotFoundError();
  await deleteFeatureFlag(db, key);
  await audit(db, actorId, "delete", key);
  return { deleted: true, key };
}

export async function toggleFlag(db: Db, actorId: string, key: string, enabled: boolean) {
  const flag = await toggleFeatureFlag(db, key, enabled);
  if (!flag) throw new NotFoundError();
  await audit(db, actorId, "toggle", key, { enabled });
  return flag;
}

export async function killFlag(db: Db, actorId: string, key: string) {
  const flag = await activateKillSwitch(db, key);
  if (!flag) throw new NotFoundError();
  await audit(db, actorId, "kill_switch", key);
  return flag;
}
