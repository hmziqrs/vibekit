import { describe, expect, it, spyOn } from "bun:test";

import { parseTransformQuery, transformImage } from "#lib/server/image-variants.server.ts";

const parse = (query: Record<string, string>) => parseTransformQuery(new URLSearchParams(query));

const PIXEL = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWmuVQAAAABJRU5ErkJggg=="),
  (character) => character.charCodeAt(0),
);

describe("transform query", () => {
  it.each(["avif", "webp"])("accepts the format %s", (format) => {
    expect(parse({ f: format }).format).toBe(format as "avif");
  });

  it.each(["png", "jpeg", "gif", "../../etc/passwd", ""])("rejects the format %p", (format) => {
    expect(parse({ f: format }).format).toBeUndefined();
  });

  it.each(["contain", "cover", "crop", "scale-down"])("accepts the fit %s", (fit) => {
    expect(parse({ fit }).fit).toBe(fit as "cover");
  });

  it.each(["fill", "stretch", "none", ""])("rejects the fit %p", (fit) => {
    expect(parse({ fit }).fit).toBeUndefined();
  });

  it("clamps width and height to 1..4096", () => {
    expect(parse({ w: "99999", h: "99999" })).toMatchObject({ width: 4096, height: 4096 });
    expect(parse({ w: "0" }).width).toBe(1);
    expect(parse({ w: "-100" }).width).toBe(1);
    expect(parse({ w: "800", h: "300" })).toMatchObject({ width: 800, height: 300 });
  });

  it.each(["abc", "Infinity", ""])("drops the dimension %p", (w) => {
    expect(parse({ w }).width).toBeUndefined();
  });

  it("clamps quality to 1..100 and drops text", () => {
    expect(parse({ q: "999" }).quality).toBe(100);
    expect(parse({ q: "0" }).quality).toBe(1);
    expect(parse({ q: "75" }).quality).toBe(75);
    expect(parse({ q: "high" }).quality).toBeUndefined();
  });

  it("keeps valid values and drops invalid ones in one query", () => {
    expect(parse({ f: "png", fit: "stretch", h: "300", w: "600" })).toEqual({
      width: 600,
      height: 300,
      format: undefined,
      fit: undefined,
      quality: undefined,
    });
    expect(parse({})).toEqual({
      width: undefined,
      height: undefined,
      format: undefined,
      fit: undefined,
      quality: undefined,
    });
  });
});

describe("transformImage", () => {
  it("answers an AVIF request with AVIF, or with WebP where the system cannot encode AVIF", async () => {
    const source = await new Bun.Image(PIXEL).resize(64, 32).png().bytes();
    const result = await transformImage(source, { format: "avif", width: 32 });
    const isAvif = Buffer.from(result.bytes).toString("latin1", 4, 12) === "ftypavif";
    expect(result.contentType).toBe(isAvif ? "image/avif" : "image/webp");
    if (process.platform === "darwin") expect(isAvif).toBe(true);
    else expect(await new Bun.Image(result.bytes).metadata()).toMatchObject({ width: 32, height: 16 });
  });

  it("falls back to WebP when the AVIF encoder is missing", async () => {
    const avif = spyOn(Bun.Image.prototype, "avif").mockImplementation(() => {
      throw new Error("format not supported on this machine");
    });
    try {
      const source = await new Bun.Image(PIXEL).resize(64, 32).png().bytes();
      const result = await transformImage(source, { format: "avif", width: 32 });
      expect(result.contentType).toBe("image/webp");
      expect(await new Bun.Image(result.bytes).metadata()).toMatchObject({ format: "webp", width: 32, height: 16 });
    } finally {
      avif.mockRestore();
    }
  });
});
