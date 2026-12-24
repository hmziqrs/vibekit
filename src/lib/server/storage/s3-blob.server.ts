import type { S3Settings } from "#lib/server/env.server.ts";
import type { StorageClient, StoredObject } from "#lib/server/services/types.ts";
import { parseBlobKey, requireBlobKey } from "#lib/server/storage/blob-key.ts";

function isNoSuchKey(error: unknown): boolean {
  return (error as { code?: unknown }).code === "NoSuchKey";
}

async function readObject(client: Bun.S3Client, key: string): Promise<StoredObject | null> {
  const file = client.file(key);
  try {
    const stats = await file.stat();
    return {
      body: file.stream(),
      contentType: stats.type || "application/octet-stream",
      etag: stats.etag,
      size: stats.size,
    };
  } catch (error) {
    if (isNoSuchKey(error)) return null;
    throw error;
  }
}

export function createS3BlobStore(settings: S3Settings): StorageClient {
  const client = new Bun.S3Client(settings);

  return {
    async put(key, body, opts) {
      const bytes = body instanceof Uint8Array ? body : new Uint8Array(await new Response(body).arrayBuffer());
      const contentType = opts?.contentType ?? "application/octet-stream";
      await client.write(requireBlobKey(key), bytes, { type: contentType });
      return { contentType, key, size: bytes.length, url: `/cdn/blog/${key}` };
    },

    async read(key) {
      return parseBlobKey(key) === null ? null : readObject(client, key);
    },

    async remove(key) {
      await client.delete(requireBlobKey(key));
    },

    async list(prefix, cursor, limit = 100) {
      const result = await client.list({
        maxKeys: limit,
        ...(prefix ? { prefix } : {}),
        ...(cursor ? { continuationToken: cursor } : {}),
      });
      return {
        items: (result.contents ?? []).map((object) => ({
          key: object.key,
          lastModified: object.lastModified,
          size: object.size ?? 0,
        })),
        nextCursor: result.nextContinuationToken,
        truncated: result.isTruncated ?? false,
      };
    },

    getPresignedUrl(key, expiresIn) {
      return Promise.resolve(client.presign(requireBlobKey(key), { expiresIn, method: "GET" }));
    },

    putPresignedUrl(key, contentType, expiresIn) {
      return Promise.resolve(client.presign(requireBlobKey(key), { expiresIn, method: "PUT", type: contentType }));
    },
  };
}
