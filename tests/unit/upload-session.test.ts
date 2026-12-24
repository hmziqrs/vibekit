import { user } from "#lib/server/db/tables/index.ts";
import { createUploadSession, getUploadProgress } from "#lib/server/upload-session.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";
import { chunkUploadSchema, createUploadSessionSchema, listUploadSessionsSchema } from "#lib/validators/upload.ts";
import { describe, expect, it } from "bun:test";

describe("upload Session Validators", () => {
  describe("createUploadSessionSchema", () => {
    it("validates a valid upload session", () => {
      const result = createUploadSessionSchema.safeParse({
        chunkSize: 5 * 1024 * 1024,
        fileName: "video.mp4",
        fileSize: 100 * 1024 * 1024,
        fileType: "video/mp4",
      });
      expect(result.success).toBe(true);
    });

    it("rejects chunk size below minimum", () => {
      const result = createUploadSessionSchema.safeParse({
        chunkSize: 1024,
        fileName: "test.mp4",
        fileSize: 10 * 1024 * 1024,
        fileType: "video/mp4",
      });
      expect(result.success).toBe(false);
    });

    it("rejects chunk size above maximum", () => {
      const result = createUploadSessionSchema.safeParse({
        chunkSize: 100 * 1024 * 1024,
        fileName: "test.mp4",
        fileSize: 200 * 1024 * 1024,
        fileType: "video/mp4",
      });
      expect(result.success).toBe(false);
    });

    it("rejects file size above 500MB", () => {
      const result = createUploadSessionSchema.safeParse({
        chunkSize: 5 * 1024 * 1024,
        fileName: "huge.mp4",
        fileSize: 600 * 1024 * 1024,
        fileType: "video/mp4",
      });
      expect(result.success).toBe(false);
    });

    it("rejects empty file name", () => {
      const result = createUploadSessionSchema.safeParse({
        chunkSize: 5 * 1024 * 1024,
        fileName: "",
        fileSize: 10 * 1024 * 1024,
        fileType: "video/mp4",
      });
      expect(result.success).toBe(false);
    });

    it("rejects zero file size", () => {
      const result = createUploadSessionSchema.safeParse({
        chunkSize: 5 * 1024 * 1024,
        fileName: "test.mp4",
        fileSize: 0,
        fileType: "video/mp4",
      });
      expect(result.success).toBe(false);
    });

    it("trims file name whitespace", () => {
      const result = createUploadSessionSchema.safeParse({
        chunkSize: 5 * 1024 * 1024,
        fileName: "  test.mp4  ",
        fileSize: 10 * 1024 * 1024,
        fileType: "video/mp4",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.fileName).toBe("test.mp4");
      }
    });
  });

  describe("chunkUploadSchema", () => {
    it("validates valid chunk index", () => {
      const result = chunkUploadSchema.safeParse({ chunkIndex: 0 });
      expect(result.success).toBe(true);
    });

    it("validates large chunk index", () => {
      const result = chunkUploadSchema.safeParse({ chunkIndex: 999 });
      expect(result.success).toBe(true);
    });

    it("rejects negative chunk index", () => {
      const result = chunkUploadSchema.safeParse({ chunkIndex: -1 });
      expect(result.success).toBe(false);
    });
  });

  describe("listUploadSessionsSchema", () => {
    it("validates empty params", () => {
      const result = listUploadSessionsSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    it("validates with status filter", () => {
      const result = listUploadSessionsSchema.safeParse({ status: "uploading" });
      expect(result.success).toBe(true);
    });

    it("rejects invalid status", () => {
      const result = listUploadSessionsSchema.safeParse({ status: "invalid" });
      expect(result.success).toBe(false);
    });
  });
});

describe("upload Progress Calculation", () => {
  const progress = (received: number, totalChunks: number) =>
    getUploadProgress({ receivedChunks: Array.from({ length: received }, (_, i) => i), totalChunks });

  it("calculates 0% for no chunks received", () => {
    expect(progress(0, 10)).toMatchObject({ percent: 0, receivedChunks: 0 });
  });

  it("calculates 50% for half chunks received", () => {
    expect(progress(5, 10).percent).toBe(50);
  });

  it("calculates 100% when all chunks received", () => {
    expect(progress(10, 10).percent).toBe(100);
  });

  it("handles zero total chunks", () => {
    expect(progress(0, 0).percent).toBe(0);
  });
});

describe("chunk Count Calculation", () => {
  const MEGABYTE = 1024 * 1024;
  const db = createTestDb();
  db.insert(user).values({ id: "user-1", name: "U", email: "u@example.test" }).run();

  async function chunksFor(megabytes: number): Promise<number> {
    const session = await createUploadSession(db, {
      chunkSize: 5 * MEGABYTE,
      fileName: "a.bin",
      fileSize: megabytes * MEGABYTE,
      fileType: "video/mp4",
      userId: "user-1",
    });
    return session.totalChunks;
  }

  it("calculates total chunks correctly", async () => {
    expect(await chunksFor(40)).toBe(8);
  });

  it("handles file size exactly divisible by chunk size", async () => {
    expect(await chunksFor(10)).toBe(2);
  });

  it("handles file size with remainder", async () => {
    expect(await chunksFor(11)).toBe(3);
  });
});
