import { mkdirSync } from "node:fs";
import { mkdir, open, readdir, readFile, rename, rm, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

import { AppError } from "#lib/server/errors.ts";
import type { ListObjectSummary, PutOptions, StorageClient, StoredObject } from "#lib/server/services/types.ts";
import { parseBlobKey, requireBlobKey } from "#lib/server/storage/blob-key.ts";

const META_SUFFIX = ".meta.json";
const TEMP_PREFIX = ".tmp-";

type Meta = Record<string, string>;

export class PresignUnsupportedError extends AppError {
  constructor() {
    super(400, "bad_request", "Presigned uploads need the S3 storage driver. Use /api/uploads/session.");
    this.name = "PresignUnsupportedError";
  }
}

function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "ENOTDIR";
}

async function fileStat(path: string) {
  try {
    const stats = await stat(path);
    return stats.isFile() ? stats : null;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

async function readMeta(path: string): Promise<Meta> {
  try {
    return JSON.parse(await readFile(path + META_SUFFIX, "utf8")) as Meta;
  } catch (error) {
    if (isMissing(error) || error instanceof SyntaxError) return {};
    throw error;
  }
}

async function writeAtomic(path: string, data: Uint8Array | string): Promise<void> {
  const temporary = join(dirname(path), TEMP_PREFIX + Bun.randomUUIDv7());
  try {
    const handle = await open(temporary, "wx");
    try {
      await handle.writeFile(data);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

function isHidden(name: string): boolean {
  return name.endsWith(META_SUFFIX) || name.startsWith(TEMP_PREFIX);
}

async function* walkKeys(root: string, prefix = ""): AsyncGenerator<string> {
  const entries = await readdir(join(root, prefix), { withFileTypes: true });
  const names = entries
    .filter((entry) => entry.isDirectory() || (entry.isFile() && !isHidden(entry.name)))
    .map((entry) => (entry.isDirectory() ? `${entry.name}/` : entry.name))
    .toSorted();
  for (const name of names) {
    if (name.endsWith("/")) yield* walkKeys(root, prefix + name);
    else yield prefix + name;
  }
}

async function summarize(root: string, key: string): Promise<ListObjectSummary> {
  const path = join(root, key);
  const [stats, meta] = await Promise.all([stat(path), readMeta(path)]);
  return { contentType: meta["contentType"], key, lastModified: stats.mtime.toISOString(), size: stats.size };
}

async function readObject(path: string): Promise<StoredObject | null> {
  const stats = await fileStat(path);
  if (!stats) return null;
  const meta = await readMeta(path);
  return {
    body: Bun.file(path).stream(),
    cacheControl: meta["cacheControl"],
    contentType: meta["contentType"] ?? "application/octet-stream",
    etag: `W/"${stats.size.toString(16)}-${Math.trunc(stats.mtimeMs).toString(16)}"`,
    size: stats.size,
  };
}

function metaOf(opts: PutOptions | undefined): Meta {
  const meta: Meta = { ...opts?.metadata };
  if (opts?.contentType) meta["contentType"] = opts.contentType;
  if (opts?.cacheControl) meta["cacheControl"] = opts.cacheControl;
  return meta;
}

export function createFsBlobStore(directory: string): StorageClient {
  const root = resolve(directory);
  mkdirSync(root, { recursive: true });
  const locate = (key: string) => join(root, requireBlobKey(key));
  const isObjectKey = (key: string) => parseBlobKey(key) !== null && !isHidden(key.slice(key.lastIndexOf("/") + 1));

  return {
    async put(key, body, opts) {
      if (!isObjectKey(key)) requireBlobKey("");
      const path = locate(key);
      const bytes = body instanceof Uint8Array ? body : new Uint8Array(await new Response(body).arrayBuffer());
      await mkdir(dirname(path), { recursive: true });
      await writeAtomic(path, bytes);
      const meta = metaOf(opts);
      if (Object.keys(meta).length > 0) await writeAtomic(path + META_SUFFIX, JSON.stringify(meta));
      else await rm(path + META_SUFFIX, { force: true });
      return {
        contentType: opts?.contentType ?? "application/octet-stream",
        key,
        size: bytes.length,
        url: `/cdn/blog/${key}`,
      };
    },

    async read(key) {
      return isObjectKey(key) ? readObject(join(root, key)) : null;
    },

    async remove(key) {
      const path = locate(key);
      if (await fileStat(path)) await rm(path, { force: true });
      await rm(path + META_SUFFIX, { force: true });
    },

    async list(prefix = "", cursor = "", limit = 100) {
      const keys: string[] = [];
      for await (const key of walkKeys(root)) {
        if (key <= cursor || !key.startsWith(prefix)) continue;
        keys.push(key);
        if (keys.length > limit) break;
      }
      const page = keys.slice(0, limit);
      const truncated = keys.length > limit;
      return {
        items: await Promise.all(page.map((key) => summarize(root, key))),
        nextCursor: truncated ? page.at(-1) : undefined,
        truncated,
      };
    },

    getPresignedUrl(key) {
      return Promise.resolve(`/cdn/blog/${requireBlobKey(key)}`);
    },

    putPresignedUrl() {
      return Promise.reject(new PresignUnsupportedError());
    },
  };
}
