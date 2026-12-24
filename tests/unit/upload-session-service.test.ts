import { beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { uploadSession, user } from "#lib/server/db/tables/index.ts";
import {
  cleanupExpiredSessions,
  completeUploadSession,
  createUploadSession,
  deleteUploadSession,
  failUploadSession,
  getUploadProgress,
  getUploadSession,
  recordChunk,
} from "#lib/server/upload-session.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const db = createTestDb();
db.insert(user).values({ id: "user-1", name: "Ada", email: "ada@example.com" }).run();

const sessionId = "019f1a2b-3c4d-7e5f-8a9b-0c1d2e3f4a5b";
const megabyte = 1024 * 1024;

function seed(values: Partial<typeof uploadSession.$inferInsert> = {}): void {
  db.insert(uploadSession)
    .values({
      chunkSize: 5 * megabyte,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      fileName: "test.mp4",
      fileSize: 50 * megabyte,
      fileType: "video/mp4",
      id: sessionId,
      status: "pending",
      totalChunks: 10,
      userId: "user-1",
      ...values,
    })
    .run();
}

const stored = (id = sessionId) => db.select().from(uploadSession).where(eq(uploadSession.id, id)).get();
const create = (fileSize: number, chunkSize = 5 * megabyte) =>
  createUploadSession(db, { chunkSize, fileName: "test.mp4", fileSize, fileType: "video/mp4", userId: "user-1" });
const chunk = (chunkIndex: number) => recordChunk(db, { sessionId, chunkIndex });

beforeEach(() => {
  db.delete(uploadSession).run();
});

describe("upload-session service", () => {
  describe("createUploadSession", () => {
    it("creates a session with valid input", async () => {
      const result = await create(100 * megabyte);

      expect(result.totalChunks).toBe(20);
      expect(result.chunkSize).toBe(5 * megabyte);
      expect(stored(result.id)).toMatchObject({ status: "pending", totalChunks: 20, userId: "user-1" });
    });

    it("rejects a file above 500MB", async () => {
      await expect(create(600 * megabyte)).rejects.toThrow("File size exceeds maximum");
    });

    it("rejects a chunk size below the minimum", async () => {
      await expect(create(50 * megabyte, 512 * 1024)).rejects.toThrow("Chunk size must be between");
    });

    it("rejects a chunk size above the maximum", async () => {
      await expect(create(50 * megabyte, 100 * megabyte)).rejects.toThrow("Chunk size must be between");
    });

    it("calculates the chunk count", async () => {
      expect((await create(15 * megabyte)).totalChunks).toBe(3);
    });

    it("rounds the chunk count up for a partial last chunk", async () => {
      expect((await create(13 * megabyte)).totalChunks).toBe(3);
    });
  });

  describe("getUploadSession", () => {
    it("returns the session when found", async () => {
      seed();

      expect((await getUploadSession(db, sessionId))?.["id"]).toBe(sessionId);
    });

    it("returns null when not found", async () => {
      expect(await getUploadSession(db, "missing")).toBeNull();
    });
  });

  describe("recordChunk", () => {
    it("records a chunk and returns progress", async () => {
      seed({ totalChunks: 3 });

      expect(await chunk(0)).toEqual({ complete: false, receivedChunks: [0], totalChunks: 3 });
      expect(stored()).toMatchObject({ receivedChunks: [0], status: "uploading" });
    });

    it("completes when every chunk has arrived", async () => {
      seed({ receivedChunks: [0, 1], totalChunks: 3 });

      expect(await chunk(2)).toMatchObject({ complete: true, receivedChunks: [0, 1, 2] });
      expect(stored()?.status).toBe("complete");
    });

    it("ignores a duplicate chunk", async () => {
      seed({ receivedChunks: [0, 1], totalChunks: 3 });

      expect(await chunk(0)).toMatchObject({ complete: false, receivedChunks: [0, 1] });
    });

    it("throws for a missing session", async () => {
      await expect(chunk(0)).rejects.toThrow("Upload session not found");
    });

    it("rejects a session id that is not a UUID", async () => {
      await expect(recordChunk(db, { sessionId: "../../../etc/passwd", chunkIndex: 0 })).rejects.toThrow(
        "Invalid session ID format",
      );
    });

    it("throws for an expired session", async () => {
      seed({ status: "expired" });

      await expect(chunk(0)).rejects.toThrow("has expired");
    });

    it("throws for a completed session", async () => {
      seed({ status: "complete" });

      await expect(chunk(0)).rejects.toThrow("already completed");
    });

    it("sorts chunk indices", async () => {
      seed({ receivedChunks: [2], totalChunks: 3 });

      expect((await chunk(0)).receivedChunks).toEqual([0, 2]);
    });
  });

  describe("completeUploadSession", () => {
    it("stores the storage key", async () => {
      seed();

      await completeUploadSession(db, sessionId, "uploads/video.mp4");

      expect(stored()).toMatchObject({ status: "complete", storageKey: "uploads/video.mp4" });
    });
  });

  describe("failUploadSession", () => {
    it("marks the session as failed", async () => {
      seed();

      await failUploadSession(db, sessionId);

      expect(stored()?.status).toBe("failed");
    });
  });

  describe("cleanupExpiredSessions", () => {
    it("marks only expired sessions", async () => {
      seed({ expiresAt: new Date(Date.now() - 1000) });
      seed({ id: "019f1a2b-3c4d-7e5f-8a9b-0c1d2e3f4a5c" });

      await cleanupExpiredSessions(db);

      expect(stored()?.status).toBe("expired");
      expect(stored("019f1a2b-3c4d-7e5f-8a9b-0c1d2e3f4a5c")?.status).toBe("pending");
    });
  });

  describe("deleteUploadSession", () => {
    it("deletes the session", async () => {
      seed();

      await deleteUploadSession(db, sessionId);

      expect(stored()).toBeUndefined();
    });
  });

  describe("getUploadProgress", () => {
    it("calculates progress correctly", () => {
      const result = getUploadProgress({ receivedChunks: [0, 1, 2], totalChunks: 5 });
      expect(result.percent).toBe(60);
      expect(result.receivedChunks).toBe(3);
      expect(result.totalChunks).toBe(5);
    });

    it("handles zero totalChunks", () => {
      const result = getUploadProgress({ receivedChunks: [], totalChunks: 0 });
      expect(result.percent).toBe(0);
    });

    it("handles 100% completion", () => {
      const result = getUploadProgress({ receivedChunks: [0, 1, 2, 3, 4], totalChunks: 5 });
      expect(result.percent).toBe(100);
    });

    it("handles missing receivedChunks", () => {
      const result = getUploadProgress({ totalChunks: 5 });
      expect(result.percent).toBe(0);
      expect(result.receivedChunks).toBe(0);
    });
  });
});
