import { afterAll, describe, expect, it } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { loginAttempt, uploadSession, user } from "#lib/server/db/tables/index.ts";
import { runCleanup } from "#lib/domains/system/cleanup.server.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const temporary = temporaryDatabase();
afterAll(temporary.remove);
const { db } = temporary;

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

describe("runCleanup leftovers", () => {
  it("removes abandoned uploads with their chunks and keeps live and finished ones", async () => {
    const chunks = mkdtempSync(join(tmpdir(), "vibekit-chunks-"));
    const previous = process.env["CHUNK_TEMP_DIR"];
    process.env["CHUNK_TEMP_DIR"] = chunks;
    try {
      const now = new Date();
      await db.insert(user).values({ email: "u@example.com", id: "u1", name: "U" });
      const add = async (id: string, expiresIn: number, storageKey: string | null = null) => {
        await db.insert(uploadSession).values({
          chunkSize: 1,
          expiresAt: new Date(now.getTime() + expiresIn),
          fileName: "a.bin",
          fileSize: 1,
          fileType: "application/octet-stream",
          id,
          storageKey,
          totalChunks: 1,
          userId: "u1",
        });
        mkdirSync(join(chunks, id));
        writeFileSync(join(chunks, id, "0.chunk"), "x");
      };
      await add("abandoned", -HOUR_MS);
      await add("just-expired", -1000);
      await add("live", HOUR_MS);
      await add("finished", -HOUR_MS, "stored.bin");

      expect((await runCleanup(db, now)).purged.uploads).toBe(1);
      const left = await db.select({ id: uploadSession.id }).from(uploadSession);
      expect(left.map(({ id }) => id).toSorted()).toEqual(["finished", "just-expired", "live"]);
      expect(existsSync(join(chunks, "abandoned"))).toBe(false);
      expect(existsSync(join(chunks, "live", "0.chunk"))).toBe(true);
    } finally {
      if (previous === undefined) delete process.env["CHUNK_TEMP_DIR"];
      else process.env["CHUNK_TEMP_DIR"] = previous;
    }
  });

  it("keeps the row of an upload whose chunks could not be removed", async () => {
    const previous = process.env["CHUNK_TEMP_DIR"];
    process.env["CHUNK_TEMP_DIR"] = "\0";
    try {
      const before = db.select().from(uploadSession).all().length;
      expect((await runCleanup(db, new Date(Date.now() + 2 * DAY_MS))).purged.uploads).toBe(0);
      expect(db.select().from(uploadSession).all()).toHaveLength(before);
    } finally {
      if (previous === undefined) delete process.env["CHUNK_TEMP_DIR"];
      else process.env["CHUNK_TEMP_DIR"] = previous;
    }
  });

  it("forgets sign-in attempts after 30 days", async () => {
    const now = new Date();
    await db.insert(loginAttempt).values([
      { attemptCount: 2, id: "old@example.com", lastAttemptAt: new Date(now.getTime() - 31 * DAY_MS) },
      { attemptCount: 2, id: "new@example.com", lastAttemptAt: new Date(now.getTime() - DAY_MS) },
    ]);
    expect((await runCleanup(db, now)).purged.loginAttempts).toBe(1);
    expect(await db.select({ id: loginAttempt.id }).from(loginAttempt)).toEqual([{ id: "new@example.com" }]);
  });
});
