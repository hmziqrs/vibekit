import { describe, expect, it } from "bun:test";

import { variantSrcset, variantUrl } from "#lib/server/image-variants.server.ts";

describe("image-processing", () => {
  describe("variant URLs", () => {
    it("serves the original from /cdn/blog when no width is asked for", () => {
      expect(variantUrl("a/photo.jpg")).toBe("/cdn/blog/a/photo.jpg");
    });

    it("rounds a width up to the next stored variant", () => {
      expect(variantUrl("a/photo.jpg", 800)).toBe("/cdn/blog/a/photo.jpg?w=960");
      expect(variantUrl("a/photo.jpg", 4000)).toBe("/cdn/blog/a/photo.jpg?w=1920");
    });

    it("builds a srcset with every variant width and the asked format", () => {
      const entries = variantSrcset("a/photo.jpg", "avif").split(", ");
      expect(entries).toHaveLength(5);
      expect(entries[0]).toBe("/cdn/blog/a/photo.jpg?w=320&f=avif 320w");
      expect(entries[4]).toBe("/cdn/blog/a/photo.jpg?w=1920&f=avif 1920w");
    });
  });

  describe("extractImageMetadata", () => {
    it("extracts metadata for jpg file", async () => {
      const { extractImageMetadata } = await import("#lib/server/image-processing.ts");
      const meta = extractImageMetadata("photo.jpg", 1024 * 512);
      expect(meta).toEqual({
        extension: "jpg",
        filename: "photo.jpg",
        mimeType: "image/jpeg",
        size: 524288,
        sizeFormatted: "512.0KB",
      });
    });

    it("extracts metadata for png file", async () => {
      const { extractImageMetadata } = await import("#lib/server/image-processing.ts");
      const meta = extractImageMetadata("image.png", 1024 * 1024 * 3);
      expect(meta.mimeType).toBe("image/png");
      expect(meta.extension).toBe("png");
      expect(meta.sizeFormatted).toBe("3.0MB");
    });

    it("extracts metadata for webp file", async () => {
      const { extractImageMetadata } = await import("#lib/server/image-processing.ts");
      const meta = extractImageMetadata("photo.webp", 500);
      expect(meta.mimeType).toBe("image/webp");
      expect(meta.sizeFormatted).toBe("500B");
    });

    it("extracts metadata for gif file", async () => {
      const { extractImageMetadata } = await import("#lib/server/image-processing.ts");
      const meta = extractImageMetadata("anim.gif", 2048);
      expect(meta.mimeType).toBe("image/gif");
    });

    it("extracts metadata for avif file", async () => {
      const { extractImageMetadata } = await import("#lib/server/image-processing.ts");
      const meta = extractImageMetadata("image.avif", 100);
      expect(meta.mimeType).toBe("image/avif");
    });

    it("returns octet-stream for unknown extensions", async () => {
      const { extractImageMetadata } = await import("#lib/server/image-processing.ts");
      const meta = extractImageMetadata("file.xyz", 100);
      expect(meta.mimeType).toBe("application/octet-stream");
      expect(meta.extension).toBe("xyz");
    });

    it("handles file with no extension", async () => {
      const { extractImageMetadata } = await import("#lib/server/image-processing.ts");
      const meta = extractImageMetadata("noext", 100);
      expect(meta.extension).toBe("noext");
      expect(meta.mimeType).toBe("application/octet-stream");
    });

    it("formats small sizes in bytes", async () => {
      const { extractImageMetadata } = await import("#lib/server/image-processing.ts");
      const meta = extractImageMetadata("tiny.png", 512);
      expect(meta.sizeFormatted).toBe("512B");
    });

    it("formats KB sizes correctly", async () => {
      const { extractImageMetadata } = await import("#lib/server/image-processing.ts");
      const meta = extractImageMetadata("mid.jpg", 1500);
      expect(meta.sizeFormatted).toBe("1.5KB");
    });
  });
});
