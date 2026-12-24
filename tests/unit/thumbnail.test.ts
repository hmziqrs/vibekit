import { afterAll, beforeAll, describe, expect, it } from "bun:test";

import type { StorageClient } from "#lib/server/services/types.ts";
import { createFsBlobStore } from "#lib/server/storage/fs-blob.server.ts";
import { generateThumbnail, getThumbnailKey, getThumbnailSizes } from "#lib/server/thumbnail.ts";
import { tempDirectory } from "#root/tests/db/temp-database.ts";

describe("thumbnail utilities", () => {
  describe("getThumbnailKey", () => {
    it("generates correct thumbnail key for jpg", () => {
      const result = getThumbnailKey("blog/my-photo.jpg", "200x200");
      expect(result).toBe("thumbs/blog/my-photo_200x200.jpg");
    });

    it("generates correct thumbnail key for png", () => {
      const result = getThumbnailKey("uploads/image.png", "100x100");
      expect(result).toBe("thumbs/uploads/image_100x100.png");
    });

    it("handles keys with multiple dots", () => {
      const result = getThumbnailKey("blog/my.photo.v2.webp", "400x400");
      expect(result).toBe("thumbs/blog/my.photo.v2_400x400.webp");
    });

    it("defaults to jpg extension when no dot present", () => {
      const result = getThumbnailKey("blog/photo", "200x200");
      expect(result).toBe("thumbs/blog/photo_200x200.jpg");
    });

    it("handles nested paths", () => {
      const result = getThumbnailKey("a/b/c/image.jpeg", "200x200");
      expect(result).toBe("thumbs/a/b/c/image_200x200.jpeg");
    });
  });

  describe("getThumbnailSizes", () => {
    it("returns three sizes with correct defaults", () => {
      const sizes = getThumbnailSizes();
      expect(sizes).toHaveProperty("small");
      expect(sizes).toHaveProperty("medium");
      expect(sizes).toHaveProperty("large");
    });

    it("small size is 100x100", () => {
      const sizes = getThumbnailSizes();
      expect(sizes.small).toEqual({ height: 100, quality: 75, width: 100 });
    });

    it("medium size is 200x200", () => {
      const sizes = getThumbnailSizes();
      expect(sizes.medium).toEqual({ height: 200, quality: 80, width: 200 });
    });

    it("large size is 400x400", () => {
      const sizes = getThumbnailSizes();
      expect(sizes.large).toEqual({ height: 400, quality: 85, width: 400 });
    });
  });

  describe("generateThumbnail", () => {
    const directory = tempDirectory();
    const root = directory.path("blobs");
    let storage: StorageClient;
    let picture: Uint8Array;

    beforeAll(async () => {
      storage = createFsBlobStore(root);
      const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWmMIQAAAABJRU5ErkJggg==";
      picture = await new Bun.Image(Uint8Array.fromBase64(png)).resize(600, 500).png().bytes();
    });

    const store = (key: string, contentType: string, bytes: Uint8Array = picture) =>
      storage.put(key, bytes, { contentType });
    const sizeOf = async (key: string) => {
      const stored = await storage.read(key);
      const { width, height } = await new Bun.Image(await new Response(stored?.body).bytes()).metadata();
      return { width, height, contentType: stored?.contentType, cacheControl: stored?.cacheControl };
    };

    it("returns null when file does not exist", async () => {
      expect(await generateThumbnail(storage, "nonexistent.jpg")).toBeNull();
    });

    it("returns null for non-image content types", async () => {
      await store("document.pdf", "application/pdf", new Uint8Array([1, 2, 3]));

      expect(await generateThumbnail(storage, "document.pdf")).toBeNull();
    });

    it("generates a WebP thumbnail for image/jpeg", async () => {
      await store("blog/photo.jpg", "image/jpeg");

      const result = await generateThumbnail(storage, "blog/photo.jpg");

      expect(result).toEqual({
        key: "thumbs/blog/photo_200x200.webp",
        url: "/cdn/blog/thumbs/blog/photo_200x200.webp",
      });
      expect(await sizeOf("thumbs/blog/photo_200x200.webp")).toMatchObject({
        width: 200,
        height: 200,
        contentType: "image/webp",
      });
    });

    it("respects custom options", async () => {
      await store("uploads/img.png", "image/png");

      const result = await generateThumbnail(storage, "uploads/img.png", { height: 300, width: 400 });

      expect(result?.key).toBe("thumbs/uploads/img_400x300.webp");
      expect(await sizeOf("thumbs/uploads/img_400x300.webp")).toMatchObject({ width: 400, height: 300 });
    });

    it("stores with long cache control", async () => {
      await store("photo.webp", "image/webp");

      await generateThumbnail(storage, "photo.webp");

      expect((await sizeOf("thumbs/photo_200x200.webp")).cacheControl).toBe("public, max-age=31536000");
    });

    it("reads the entire body stream before transforming", async () => {
      const chunked: StorageClient = {
        ...storage,
        read: () =>
          Promise.resolve({
            contentType: "image/png",
            body: new ReadableStream({
              start(controller) {
                controller.enqueue(picture.subarray(0, 10));
                controller.enqueue(picture.subarray(10));
                controller.close();
              },
            }),
          }),
      };

      expect(await generateThumbnail(chunked, "multi-chunk.png")).not.toBeNull();
    });

    it("returns null for bytes that are not an image", async () => {
      await store("broken.jpg", "image/jpeg", new Uint8Array([1, 2, 3]));

      expect(await generateThumbnail(storage, "broken.jpg")).toBeNull();
    });

    afterAll(() => directory.remove());
  });
});
