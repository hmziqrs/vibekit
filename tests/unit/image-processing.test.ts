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
});
