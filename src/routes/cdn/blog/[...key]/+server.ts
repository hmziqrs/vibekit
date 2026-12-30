import { json } from "@sveltejs/kit";

import {
  createImageCache,
  isTransformable,
  parseTransformQuery,
  transformImage,
  variantObjectKey,
  type TransformOptions,
} from "#lib/server/image-variants.server.ts";
import type { StorageClient, StoredObject } from "#lib/server/services/types.ts";

import type { RequestHandler } from "./$types";

const CACHED_IMAGE_BYTES = 64 * 1024 * 1024;
const cachedImage = createImageCache(CACHED_IMAGE_BYTES);
const STORED_CACHE = "public, max-age=31536000, immutable";
const TRANSFORMED_CACHE = "public, max-age=86400, stale-while-revalidate=3600";
const INLINE_TYPES = new Set(["audio/mpeg", "image/gif", "image/jpeg", "image/png", "image/webp", "video/mp4"]);

interface Delivery {
  body: Uint8Array<ArrayBuffer> | ReadableStream;
  cacheControl: string;
  contentType: string;
  etag?: string | undefined;
  size?: number | undefined;
}

interface ByteRange {
  start: number;
  end: number;
}

function stored(object: StoredObject): Delivery {
  return { ...object, cacheControl: object.cacheControl ?? STORED_CACHE };
}

async function bytesOf(body: Delivery["body"]): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(body).arrayBuffer());
}

async function variant(storage: StorageClient, key: string, options: TransformOptions): Promise<StoredObject | null> {
  const { width, height, fit, format } = options;
  const onlyWidth = height === undefined && fit === undefined && format !== "avif";
  return width !== undefined && onlyWidth ? storage.read(variantObjectKey(key, width)) : null;
}

async function deliver(storage: StorageClient, key: string, query: URLSearchParams): Promise<Delivery | null> {
  const original = await storage.read(key);
  if (!original) return null;

  const options = parseTransformQuery(query);
  const wantsTransform = Object.values(options).some((value) => value !== undefined);
  if (!wantsTransform || !isTransformable(original.contentType)) return stored(original);

  const ready = await variant(storage, key, options);
  if (ready) {
    await original.body.cancel();
    return stored(ready);
  }

  let consumed = false;
  const identity = JSON.stringify([key, original.etag, original.size, options]);
  const transformed = cachedImage(identity, async () => {
    consumed = true;
    const image = await transformImage(await bytesOf(original.body), options);
    const copy = new Uint8Array(image.bytes);
    return { bytes: copy, contentType: image.contentType, etag: `W/"${Bun.hash(copy).toString(16)}"` };
  });
  if (!consumed) await original.body.cancel();
  const { bytes, contentType, etag } = await transformed;
  return { body: bytes, cacheControl: TRANSFORMED_CACHE, contentType, etag, size: bytes.length };
}

function parseRange(header: string | null, size: number): ByteRange | "unsatisfiable" | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  const [, first = "", last = ""] = match ?? [];
  if (!first && !last) return null;
  const start = first ? Number(first) : Math.max(0, size - Number(last));
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1;
  if (first && last && Number(last) < start) return null;
  return start < size && start <= end ? { start, end } : "unsatisfiable";
}

export const GET: RequestHandler = async ({ params, locals, request, url }) => {
  const delivery = await deliver(locals.deps.storage, params.key, url.searchParams);
  if (!delivery) return json({ error: "Not found" }, { status: 404 });

  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Cache-Control": delivery.cacheControl,
    "Content-Type": delivery.contentType,
    "X-Content-Type-Options": "nosniff",
  });
  if (delivery.etag) headers.set("ETag", delivery.etag);
  if (!INLINE_TYPES.has(delivery.contentType)) headers.set("Content-Disposition", "attachment");

  if (delivery.etag && request.headers.get("if-none-match") === delivery.etag) {
    await new Response(delivery.body).body?.cancel();
    return new Response(null, { status: 304, headers });
  }

  const size = delivery.size;
  // why: RFC 9110 forbids weak validators in If-Range, and every ETag here is weak, so it gets the whole file.
  const header = request.headers.has("if-range") ? null : request.headers.get("range");
  const range = size === undefined ? null : parseRange(header, size);

  if (range === "unsatisfiable") {
    headers.set("Content-Range", `bytes */${size}`);
    await new Response(delivery.body).body?.cancel();
    return new Response(null, { status: 416, headers });
  }

  if (range) {
    const bytes = await bytesOf(delivery.body);
    headers.set("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
    headers.set("Content-Length", String(range.end - range.start + 1));
    return new Response(bytes.subarray(range.start, range.end + 1), { status: 206, headers });
  }

  if (size !== undefined) headers.set("Content-Length", String(size));
  return new Response(delivery.body, { headers });
};
