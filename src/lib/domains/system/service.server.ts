import { sql } from "drizzle-orm";

import manifest from "#root/package.json" with { type: "json" };
import type { CheckState, HealthReport } from "#lib/domains/system/contract.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import type { StorageClient } from "#lib/server/services/types.ts";

async function probe(check: () => unknown): Promise<CheckState> {
  try {
    await check();
    return "healthy";
  } catch {
    return "unhealthy";
  }
}

export async function checkHealth(
  db: Db | undefined,
  storage: Pick<StorageClient, "list"> | undefined,
): Promise<HealthReport> {
  const database = db ? await probe(() => db.all(sql`SELECT 1`)) : "unhealthy";
  const files = storage ? await probe(() => storage.list(undefined, undefined, 1)) : "unhealthy";
  return {
    checks: { database, storage: files },
    status: database === "healthy" && files === "healthy" ? "healthy" : "degraded",
    timestamp: new Date().toISOString(),
    version: manifest.version,
  };
}
