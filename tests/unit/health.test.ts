import "#root/tests/preload.server.ts";
import { afterAll, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { checkHealth } from "#lib/domains/system/service.server.ts";
import { openDatabase } from "#lib/server/db/client.server.ts";
import { createFsBlobStore } from "#lib/server/storage/fs-blob.server.ts";

const directory = mkdtempSync(join(tmpdir(), "vibekit-health-"));
const database = openDatabase(join(directory, "health.db"));

afterAll(() => {
  database.close();
  rmSync(directory, { recursive: true, force: true });
});

describe("health", () => {
  const storage = createFsBlobStore(join(directory, "uploads"));

  it("is healthy when the database and storage answer", async () => {
    const report = await checkHealth(database.db, storage);
    expect(report.status).toBe("healthy");
    expect(report.checks).toEqual({ database: "healthy", storage: "healthy" });
    expect(Number.isNaN(Date.parse(report.timestamp))).toBe(false);
    expect(report.version).toBeString();
  });

  it("A-33 is degraded when there is no storage", async () => {
    const report = await checkHealth(database.db, undefined);
    expect(report.status).toBe("degraded");
    expect(report.checks.storage).toBe("unhealthy");
  });

  it("A-33 is degraded when the upload directory is gone", async () => {
    const gone = createFsBlobStore(join(directory, "gone"));
    rmSync(join(directory, "gone"), { recursive: true });
    expect((await checkHealth(database.db, gone)).checks.storage).toBe("unhealthy");
  });

  it("is degraded when there is no database", async () => {
    expect((await checkHealth(undefined, storage)).checks.database).toBe("unhealthy");
  });
});
