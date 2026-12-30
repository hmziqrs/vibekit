import { deflateSync, inflateSync } from "node:zlib";

import type { StorageClient } from "#lib/server/services/types.ts";

type Pixels = number;

export const VARIANT_WIDTHS = [320, 640, 960, 1280, 1920] as const;
const MAX_PIXELS = 40_000_000;
const TRANSFORMABLE = new Set(["image/gif", "image/jpeg", "image/png", "image/webp"]);
const FORMATS = ["avif", "webp"] as const;
const FITS = ["contain", "cover", "crop", "scale-down"] as const;
const PNG_SIGNATURE_LENGTH = 8;
const PNG_CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

type Format = (typeof FORMATS)[number];
type Fit = (typeof FITS)[number];

export interface TransformOptions {
  width?: Pixels | undefined;
  height?: Pixels | undefined;
  format?: Format | undefined;
  fit?: Fit | undefined;
  quality?: number | undefined;
}

interface Size {
  width: Pixels;
  height: Pixels;
}

export interface TransformedImage {
  bytes: Uint8Array<ArrayBuffer>;
  contentType: string;
  etag: string;
}

export function createImageCache(maxBytes: number) {
  const entries = new Map<string, { image: Promise<TransformedImage>; size: number }>();
  let held = 0;

  function forget(key: string): void {
    held -= entries.get(key)?.size ?? 0;
    entries.delete(key);
  }

  function weigh(key: string, size: number): void {
    const entry = entries.get(key);
    if (!entry || size > maxBytes) {
      forget(key);
      return;
    }
    entry.size = size;
    held += size;
    for (const [oldest, { size: weight }] of entries) {
      if (held <= maxBytes) return;
      if (weight > 0) forget(oldest);
    }
  }

  return (key: string, render: () => Promise<TransformedImage>): Promise<TransformedImage> => {
    const found = entries.get(key);
    const entry = found ?? { image: render(), size: 0 };
    entries.delete(key);
    entries.set(key, entry);
    if (!found) {
      void entry.image.then(
        ({ bytes }) => weigh(key, bytes.length),
        () => forget(key),
      );
    }
    return entry.image;
  };
}

export function isTransformable(contentType: string): boolean {
  return TRANSFORMABLE.has(contentType);
}

export function variantObjectKey(key: string, width: Pixels): string {
  return `variants/${key}/${width}.webp`;
}

function variantSize(size: Pixels): Pixels {
  return VARIANT_WIDTHS.find((candidate) => candidate >= size) ?? 1920;
}

export function variantUrl(key: string, width?: Pixels): string {
  const url = `/cdn/blog/${key}`;
  if (width === undefined) return url;
  return `${url}?w=${variantSize(width)}`;
}

export function variantSrcset(key: string, format?: Format): string {
  const suffix = format ? `&f=${format}` : "";
  return VARIANT_WIDTHS.map((width) => `${variantUrl(key, width)}${suffix} ${width}w`).join(", ");
}

function requestedStep(value: string | null): Pixels | undefined {
  const number = value ? Number(value) : Number.NaN;
  return Number.isInteger(number) ? variantSize(number) : undefined;
}

export function parseTransformQuery(query: URLSearchParams): TransformOptions {
  return {
    width: requestedStep(query.get("w")),
    height: requestedStep(query.get("h")),
    format: FORMATS.find((format) => format === query.get("f")),
    fit: FITS.find((fit) => fit === query.get("fit")),
  };
}

export function transformUrl(key: string, options: TransformOptions): string {
  const { width, height, format, fit, quality } = options;
  const pairs = Object.entries({ w: width, h: height, f: format, fit, q: quality })
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => `${name}=${value}`);
  return pairs.length > 0 ? `${variantUrl(key)}?${pairs.join("&")}` : variantUrl(key);
}

function uint32(value: number): Buffer {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value >>> 0);
  return bytes;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  return Buffer.concat([uint32(data.length), body, uint32(Bun.hash.crc32(body))]);
}

function readChunks(png: Buffer): { type: string; data: Buffer }[] {
  const chunks: { type: string; data: Buffer }[] = [];
  for (let offset = PNG_SIGNATURE_LENGTH; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    chunks.push({
      type: png.toString("latin1", offset + 4, offset + 8),
      data: png.subarray(offset + 8, offset + 8 + length),
    });
    offset += length + 12;
  }
  return chunks;
}

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const distances = [Math.abs(estimate - left), Math.abs(estimate - up), Math.abs(estimate - upLeft)] as const;
  if (distances[0] <= distances[1] && distances[0] <= distances[2]) return left;
  return distances[1] <= distances[2] ? up : upLeft;
}

const PREDICTORS = [
  () => 0,
  (left: number) => left,
  (_left: number, up: number) => up,
  (left: number, up: number) => (left + up) >> 1,
  paeth,
];

function unfilter(filtered: Buffer, stride: number, height: number, bpp: number): Buffer {
  const rows = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const source = y * (stride + 1);
    const predict = PREDICTORS[filtered[source] ?? 0] ?? paeth;
    for (let x = 0; x < stride; x++) {
      const at = y * stride + x;
      const left = x >= bpp ? (rows[at - bpp] ?? 0) : 0;
      const up = y > 0 ? (rows[at - stride] ?? 0) : 0;
      const upLeft = x >= bpp && y > 0 ? (rows[at - stride - bpp] ?? 0) : 0;
      rows[at] = ((filtered[source + 1 + x] ?? 0) + predict(left, up, upLeft)) & 0xff;
    }
  }
  return rows;
}

// why: Bun 1.5.0 Bun.Image has no crop, so the box is cut from the PNG it encodes.
function cropPng(bytes: Uint8Array, box: Size): Uint8Array {
  const png = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks = readChunks(png);
  const header = chunks.find((chunk) => chunk.type === "IHDR")?.data;
  if (!header) throw new Error("PNG has no header");
  const width = header.readUInt32BE(0);
  const height = header.readUInt32BE(4);
  const bpp = ((PNG_CHANNELS[header[9] ?? 0] ?? 0) * (header[8] ?? 0)) / 8;
  if (!Number.isInteger(bpp) || bpp === 0 || header[12] !== 0) throw new Error("PNG layout cannot be cropped");
  const data = Buffer.concat(chunks.filter((chunk) => chunk.type === "IDAT").map((chunk) => chunk.data));
  const rows = unfilter(inflateSync(data), width * bpp, height, bpp);
  const left = Math.floor((width - box.width) / 2);
  const top = Math.floor((height - box.height) / 2);
  const stride = box.width * bpp;
  const cropped = Buffer.alloc((stride + 1) * box.height);
  for (let y = 0; y < box.height; y++) {
    const start = (top + y) * width * bpp + left * bpp;
    rows.copy(cropped, y * (stride + 1) + 1, start, start + stride);
  }
  const boxHeader = Buffer.from(header);
  boxHeader.writeUInt32BE(box.width, 0);
  boxHeader.writeUInt32BE(box.height, 4);
  const kept = chunks.filter((chunk) => !["IHDR", "IDAT", "IEND"].includes(chunk.type));
  return Buffer.concat([
    png.subarray(0, PNG_SIGNATURE_LENGTH),
    pngChunk("IHDR", boxHeader),
    ...kept.map((chunk) => pngChunk(chunk.type, chunk.data)),
    pngChunk("IDAT", deflateSync(cropped)),
    pngChunk("IEND", new Uint8Array()),
  ]);
}

function open(bytes: Uint8Array): Bun.Image {
  return new Bun.Image(bytes, { maxPixels: MAX_PIXELS });
}

function requestedSize(source: Size, options: TransformOptions): Size | null {
  const { width, height } = options;
  if (width === undefined && height === undefined) return null;
  return {
    width: width ?? Math.max(1, Math.round(((height ?? 0) * source.width) / source.height)),
    height: height ?? Math.max(1, Math.round(((width ?? 0) * source.height) / source.width)),
  };
}

function scaled(source: Size, scale: number): Size {
  return {
    width: Math.max(1, Math.round(source.width * scale)),
    height: Math.max(1, Math.round(source.height * scale)),
  };
}

function centreBox(source: Size, aspect: Size): Size {
  const ratio = aspect.width / aspect.height;
  return source.width / source.height > ratio
    ? { width: Math.max(1, Math.round(source.height * ratio)), height: source.height }
    : { width: source.width, height: Math.max(1, Math.round(source.width / ratio)) };
}

async function resized(png: Uint8Array, source: Size, target: Size, fit: Fit): Promise<Bun.Image> {
  const inside = Math.min(target.width / source.width, target.height / source.height);
  if (fit === "contain" || fit === "scale-down") {
    const size = scaled(source, fit === "contain" ? inside : Math.min(1, inside));
    return open(png).resize(size.width, size.height);
  }
  if (fit === "crop") {
    const box = centreBox(source, target);
    const size = scaled(box, Math.min(1, target.width / box.width, target.height / box.height));
    return open(cropPng(png, box)).resize(size.width, size.height);
  }
  const outside = scaled(source, Math.max(target.width / source.width, target.height / source.height));
  const covered = { width: Math.max(outside.width, target.width), height: Math.max(outside.height, target.height) };
  return open(cropPng(await open(png).resize(covered.width, covered.height).png().bytes(), target));
}

async function avifBytes(image: Bun.Image, quality: number): Promise<Uint8Array | null> {
  try {
    return await image.avif({ quality }).bytes();
  } catch {
    return null;
  }
}

export async function transformImage(
  bytes: Uint8Array,
  options: TransformOptions,
): Promise<{ bytes: Uint8Array; contentType: string }> {
  const png = await open(bytes).png().bytes();
  const source = await open(png).metadata();
  const target = requestedSize(source, options);
  const image = target ? await resized(png, source, target, options.fit ?? "scale-down") : open(png);
  const quality = options.quality ?? 80;
  const avif = options.format === "avif" ? await avifBytes(image, quality) : null;
  if (avif) return { bytes: avif, contentType: "image/avif" };
  return { bytes: await image.webp({ quality }).bytes(), contentType: "image/webp" };
}

export async function writeVariants(storage: StorageClient, key: string, signal?: AbortSignal): Promise<void> {
  const original = await storage.read(key);
  if (!original) return;
  const bytes = new Uint8Array(await new Response(original.body).arrayBuffer());
  for (const width of VARIANT_WIDTHS) {
    signal?.throwIfAborted();
    const variant = await open(bytes).resize(width, undefined, { withoutEnlargement: true }).webp().bytes();
    await storage.put(variantObjectKey(key, width), variant, {
      cacheControl: "public, max-age=31536000, immutable",
      contentType: "image/webp",
    });
  }
}
