import { writeAuditLog } from "#lib/server/audit.ts";
import { getConfigHistory, resolveConfig, setConfigValue } from "#lib/server/config-service.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { systemConfig } from "#lib/server/db/tables/index.ts";
import { BadRequestError } from "#lib/server/errors.ts";

import { CONFIG_DEFAULTS, PUBLIC_CONFIG_KEYS } from "./contract.ts";

export { getConfigHistory };

function definitionOf(key: string) {
  return Object.hasOwn(CONFIG_DEFAULTS, key) ? CONFIG_DEFAULTS[key] : undefined;
}

export async function resolveWithDefaults(db: Db, keys: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(keys)];
  const stored = await resolveConfig(db, unique);
  const defaults = unique.flatMap((key) => {
    const definition = definitionOf(key);
    return definition ? [[key, definition.value] as const] : [];
  });
  return { ...Object.fromEntries(defaults), ...stored };
}

export function resolvePublicConfig(db: Db, keys: string[]): Promise<Record<string, string>> {
  return resolveWithDefaults(
    db,
    keys.filter((key) => PUBLIC_CONFIG_KEYS.includes(key)),
  );
}

export function listConfig(db: Db) {
  const rows = new Map(
    db
      .select()
      .from(systemConfig)
      .all()
      .map((row) => [row.key, row]),
  );
  return Object.entries(CONFIG_DEFAULTS).map(([key, definition]) => {
    const row = rows.get(key);
    return {
      createdAt: row?.createdAt ?? null,
      description: row?.description ?? definition.description,
      id: row?.id ?? key,
      key,
      type: row?.type ?? definition.type,
      updatedAt: row?.updatedAt ?? null,
      value: row?.value ?? definition.value,
    };
  });
}

export async function updateConfig(db: Db, actorId: string, key: string, value: string) {
  const definition = definitionOf(key);
  if (!definition) throw new BadRequestError(`Unknown config key: ${key}`);
  if (definition.type === "boolean" && value !== "true" && value !== "false") {
    throw new BadRequestError('Boolean config requires "true" or "false"');
  }
  const { description, type } = definition;
  await setConfigValue(db, { changedBy: actorId, description, key, type, value });
  await writeAuditLog(db, {
    action: "config.update",
    entityId: key,
    entityType: "system_config",
    metadata: { key, newValue: value },
    userId: actorId,
  });
  return { key, value };
}
