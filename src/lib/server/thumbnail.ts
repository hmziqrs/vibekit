import { transformImage } from "#lib/server/image-variants.server.ts";
import type { StorageClient } from "#lib/server/services/types.ts";

export interface ThumbnailOptions {
  height?: number;
  quality?: number;
  width?: number;
}

const THUMBNAIL_PREFIX = "thumbs/";

export function getThumbnailKey(originalKey: string, size: string): string {
  const dotIdx = originalKey.lastIndexOf(".");
  const ext = dotIdx > 0 ? originalKey.slice(dotIdx + 1) : "jpg";
  const baseName = dotIdx > 0 ? originalKey.slice(0, dotIdx) : originalKey;
  return `${THUMBNAIL_PREFIX}${baseName}_${size}.${ext}`;
}

function webpThumbnailKey(originalKey: string, size: string): string {
  const key = getThumbnailKey(originalKey, size);
  return `${key.slice(0, key.lastIndexOf("."))}.webp`;
}

export async function generateThumbnail(
  storage: StorageClient,
  originalKey: string,
  options?: ThumbnailOptions,
): Promise<{ key: string; url: string } | null> {
  const { width = 200, height = 200, quality = 80 } = options ?? {};
  const stored = await storage.read(originalKey);
  if (!stored?.contentType.startsWith("image/")) return null;

  const original = new Uint8Array(await new Response(stored.body).arrayBuffer());
  const thumbnail = await transformImage(original, { fit: "cover", height, quality, width }).catch(() => null);
  if (!thumbnail) return null;

  const key = webpThumbnailKey(originalKey, `${width}x${height}`);
  await storage.put(key, thumbnail.bytes, {
    cacheControl: "public, max-age=31536000",
    contentType: thumbnail.contentType,
  });
  return { key, url: `/cdn/blog/${key}` };
}

export function getThumbnailSizes(): Record<string, ThumbnailOptions> {
  return {
    large: { height: 400, quality: 85, width: 400 },
    medium: { height: 200, quality: 80, width: 200 },
    small: { height: 100, quality: 75, width: 100 },
  };
}
