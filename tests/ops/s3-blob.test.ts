import { afterAll, describe, expect, it } from "bun:test";

import { createS3BlobStore } from "#lib/server/storage/s3-blob.server.ts";

const server = Bun.serve({
  port: 0,
  fetch: (request) => {
    if (new URL(request.url).pathname.endsWith("missing.png")) {
      return new Response("<Error><Code>NoSuchKey</Code></Error>", { status: 404 });
    }
    return new Response("<Error><Code>AccessDenied</Code></Error>", { status: 403 });
  },
});
afterAll(() => void server.stop(true));

const storage = createS3BlobStore({
  endpoint: server.url.origin,
  accessKeyId: "test",
  secretAccessKey: "test",
  bucket: "bucket",
  region: "auto",
});

describe("s3 blob store", () => {
  it("maps only NoSuchKey to null", async () => {
    expect(await storage.read("missing.png")).toBeNull();
    await expect(storage.read("denied.png")).rejects.toThrow();
  });

  it("presigns reads and uploads", async () => {
    expect(await storage.getPresignedUrl("a.png", 60)).toContain("X-Amz-Expires=60");
    expect(await storage.putPresignedUrl("a.png", "image/png", 60)).toContain("/bucket/a.png?");
  });
});
