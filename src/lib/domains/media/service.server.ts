import { and, eq } from "drizzle-orm";

import type { MediaType } from "#lib/domains/media/contract.ts";
import { PRESIGN_CONTENT_TYPES } from "#lib/domains/media/contract.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { uploadSession } from "#lib/server/db/tables/index.ts";
import { BadRequestError, ForbiddenError } from "#lib/server/errors.ts";
import { VARIANT_WIDTHS, variantObjectKey } from "#lib/server/image-variants.server.ts";
import type { ListObjectSummary, ListResult, StorageClient } from "#lib/server/services/types.ts";
import { parseBlobKey } from "#lib/server/storage/blob-key.ts";

export { purgeAbandonedUploads } from "./upload-session.server.ts";

const PRESIGN_SECONDS = 3600;
const VARIANT_PREFIX = "variants/";

const TYPE_PREFIXES: Record<MediaType, string[]> = {
  audio: ["audio/"],
  document: ["application/pdf", "text/", "application/msword", "application/vnd."],
  image: ["image/"],
  video: ["video/"],
};

function matcherFor(type: string | undefined): (item: ListObjectSummary) => boolean {
  if (!type) return () => true;
  const prefixes = TYPE_PREFIXES[type as MediaType] ?? [];
  return (item) => {
    const contentType = item.contentType ?? Bun.file(item.key).type;
    return prefixes.some((prefix) => contentType.startsWith(prefix));
  };
}

interface MediaQuery {
  prefix?: string | undefined;
  cursor?: string | undefined;
  limit: number;
  type?: string | undefined;
}

async function collect(storage: StorageClient, query: MediaQuery, found: ListObjectSummary[]): Promise<ListResult> {
  const matches = matcherFor(query.type);
  const showVariants = query.prefix?.startsWith(VARIANT_PREFIX) ?? false;
  const page = await storage.list(query.prefix, query.cursor, query.limit - found.length);
  const items = [
    ...found,
    ...page.items.filter((item) => (showVariants || !item.key.startsWith(VARIANT_PREFIX)) && matches(item)),
  ];
  const cursor = page.truncated ? page.nextCursor : undefined;
  if (cursor !== undefined && items.length < query.limit) return collect(storage, { ...query, cursor }, items);
  return { items, nextCursor: cursor, truncated: cursor !== undefined };
}

export function listMedia(storage: StorageClient, query: MediaQuery): Promise<ListResult> {
  if (query.type && !(query.type in TYPE_PREFIXES)) return Promise.resolve({ items: [], truncated: false });
  return collect(storage, query, []);
}

function requireMediaKey(key: string): string {
  const parsed = parseBlobKey(key);
  if (parsed === null) throw new BadRequestError("Invalid media key");
  return parsed;
}

async function removeWithVariants(storage: StorageClient, key: string): Promise<void> {
  await storage.remove(key);
  const variants = VARIANT_WIDTHS.map((width) => variantObjectKey(key, width)).filter((variant) =>
    parseBlobKey(variant),
  );
  await Promise.all(variants.map((variant) => storage.remove(variant)));
}

export async function deleteMedia(storage: StorageClient, keys: string[]): Promise<void> {
  await Promise.all(keys.map(requireMediaKey).map((key) => removeWithVariants(storage, key)));
}

interface Requester {
  userId: string;
  role: "admin" | "user";
}

function requireStorageKey(key: string): string {
  if (parseBlobKey(key) === null) throw new BadRequestError("Invalid storage key");
  return key;
}

function ownsUpload(db: Db, userId: string, key: string): boolean {
  const row = db
    .select({ id: uploadSession.id })
    .from(uploadSession)
    .where(
      and(eq(uploadSession.userId, userId), eq(uploadSession.status, "complete"), eq(uploadSession.storageKey, key)),
    )
    .get();
  return row !== undefined;
}

export function presignGet(db: Db, storage: StorageClient, requester: Requester, key: string): Promise<string> {
  requireStorageKey(key);
  if (requester.role !== "admin" && !ownsUpload(db, requester.userId, key)) throw new ForbiddenError();
  return storage.getPresignedUrl(key, PRESIGN_SECONDS);
}

export function presignPut(
  storage: StorageClient,
  requester: Requester,
  target: { key: string; contentType: string | undefined },
): Promise<string> {
  requireStorageKey(target.key);
  if (!target.contentType || !PRESIGN_CONTENT_TYPES.has(target.contentType)) {
    throw new BadRequestError("Invalid parameters");
  }
  if (requester.role !== "admin") throw new ForbiddenError();
  return storage.putPresignedUrl(target.key, target.contentType, PRESIGN_SECONDS);
}
