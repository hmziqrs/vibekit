import { configVersion, systemConfig } from "#lib/server/db/tables/index.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { uuid } from "#lib/server/uuid.ts";
import { and, desc, eq } from "drizzle-orm";

export async function getConfigValue(db: Db, key: string, environment?: string) {
  if (environment) {
    const envRows = await db
      .select()
      .from(systemConfig)
      .where(and(eq(systemConfig.key, `${key}:${environment}`)));
    if (envRows.length > 0) return envRows[0] as Record<string, unknown>;
  }

  const rows = await db.select().from(systemConfig).where(eq(systemConfig.key, key));
  return (rows[0] as Record<string, unknown> | undefined) ?? null;
}

export async function setConfigValue(
  db: Db,
  input: {
    changedBy?: string;
    description?: string;
    environment?: string;
    key: string;
    type?: string;
    value: string;
  },
) {
  const effectiveKey = input.environment ? `${input.key}:${input.environment}` : input.key;

  const existing = await db.select().from(systemConfig).where(eq(systemConfig.key, effectiveKey));
  const oldValue = existing.length > 0 ? ((existing[0] as Record<string, unknown>).value as string) : null;

  if (existing.length > 0) {
    await db
      .update(systemConfig)
      .set({ updatedBy: input.changedBy ?? null, value: input.value })
      .where(eq(systemConfig.key, effectiveKey));
  } else {
    await db.insert(systemConfig).values({
      description: input.description ?? null,
      environment: input.environment ?? null,
      id: uuid(),
      key: effectiveKey,
      type: (input.type ?? "string") as "boolean" | "json" | "string",
      updatedBy: input.changedBy ?? null,
      value: input.value,
    });
  }

  await db.insert(configVersion).values({
    changedBy: input.changedBy ?? null,
    configKey: input.key,
    createdAt: new Date(),
    environment: input.environment ?? null,
    id: uuid(),
    newValue: input.value,
    oldValue,
  });

  return { key: effectiveKey, value: input.value };
}

export async function getConfigHistory(db: Db, key?: string, options?: { limit?: number; offset?: number }) {
  const limit = options?.limit ?? 50;
  const offset = options?.offset ?? 0;

  const conditions = [];
  if (key) {
    conditions.push(eq(configVersion.configKey, key));
  }

  if (conditions.length > 0) {
    return db
      .select()
      .from(configVersion)
      .where(and(...conditions))
      .orderBy(desc(configVersion.createdAt))
      .limit(limit)
      .offset(offset);
  }

  return db.select().from(configVersion).orderBy(desc(configVersion.createdAt)).limit(limit).offset(offset);
}

export async function resolveConfig(db: Db, keys: string[], environment?: string) {
  const configs = await Promise.all(
    keys.map(async (key) => [key, await getConfigValue(db, key, environment)] as const),
  );
  const result: Record<string, string> = {};
  for (const [key, config] of configs) {
    if (config) result[key] = config.value as string;
  }
  return result;
}
