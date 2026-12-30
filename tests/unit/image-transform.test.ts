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

  it("rounds width and height up to a stored variant width", () => {
    expect(parse({ w: "99999", h: "99999" })).toMatchObject({ width: 1920, height: 1920 });
    expect(parse({ w: "0" }).width).toBe(320);
    expect(parse({ w: "-100" }).width).toBe(320);
    expect(parse({ w: "800", h: "300" })).toMatchObject({ width: 960, height: 320 });
    expect(parse({ w: "1280" }).width).toBe(1280);
  });

  it("allows only the five stored widths, whatever is asked for", () => {
    const asked = Array.from({ length: 4200 }, (_, size) => parse({ w: String(size) }).width);
    expect([...new Set(asked)]).toEqual([320, 640, 960, 1280, 1920]);
  });

  it.each(["abc", "Infinity", ""])("drops the dimension %p", (w) => {
    expect(parse({ w }).width).toBeUndefined();
  });

  it.each(["0", "75", "999", "high"])("ignores the quality %p, so every transform uses the default", (q) => {
    expect(parse({ q })).toEqual(parse({}));
  });

  it("keeps valid values and drops invalid ones in one query", () => {
    expect(parse({ f: "png", fit: "stretch", h: "300", w: "600" })).toEqual({
      width: 640,
      height: 320,
      format: undefined,
      fit: undefined,
    });
    expect(parse({})).toEqual({
      width: undefined,
      height: undefined,
      format: undefined,
      fit: undefined,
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
