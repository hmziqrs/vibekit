import { eq } from "drizzle-orm";

import { deleteMedia } from "#lib/domains/media/service.server.ts";
import { transact, type Db } from "#lib/server/db/client.server.ts";
import { user } from "#lib/server/db/tables/index.ts";
import { AppError, BadRequestError, ConflictError, NotFoundError } from "#lib/server/errors.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { enqueueImageVariants } from "#lib/server/jobs/platform-jobs.server.ts";
import { createLogger } from "#lib/server/logger.ts";
import type { PutResult, StorageClient } from "#lib/server/services/types.ts";
import { sniffImageType, type SniffedType } from "#lib/server/storage/sniff.ts";
import {
  assembleChunks,
  claimAssembly,
  releaseAssembly,
  cleanupChunks,
  completeUploadSession,
  getUploadSession,
  recordChunk,
} from "#lib/server/upload-session.ts";
import { generateStorageKey, matchesMagicBytes, validateFileSignature } from "#lib/server/upload.ts";
import { uuid } from "#lib/server/uuid.ts";
import { scanBuffer, scanUploadedFile } from "#lib/server/virus-scan.ts";

const AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const CHUNK_SLACK_BYTES = 1024;
const SNIFF_BYTES = 16;
const MARKUP_TYPE = /^(text\/(html|xml)|application\/(xhtml|xml)|image\/svg)/i;
const MARKUP_START = /^\s*<(!doctype\s+html|html|head|body|script|svg|\?xml)/i;
const SAFE_EXTENSION = /^(?!x?html?$|svg$|xml$)[a-z0-9]{1,10}$/;
const PUBLIC_PREFIX = "/cdn/blog/";
const ONE_YEAR = "public, max-age=31536000";

const EXTENSIONS: Record<SniffedType, string> = {
  "audio/mpeg": "mp3",
  "image/gif": "gif",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
};

const logger = createLogger("uploads");

export interface Stores {
  db: Db;
  storage: StorageClient;
}

function extensionFor(contentType: string): string {
  return EXTENSIONS[contentType as SniffedType] ?? "bin";
}

async function store(
  { db, storage }: Stores,
  key: string,
  body: Uint8Array,
  options: { contentType: string; cacheControl?: string },
): Promise<PutResult> {
  const result = await storage.put(key, body, options);
  transact(db, (tx) => enqueueImageVariants(tx, key, options.contentType));
  return result;
}

async function readChecked(file: File, rejectionStatus = 400): Promise<Uint8Array> {
  const signatureError = await validateFileSignature(file);
  if (signatureError) throw new BadRequestError(signatureError);
  const scan = await scanUploadedFile(file);
  if (!scan.clean) {
    const message = `File rejected: threat detected (${scan.threats.join(", ")})`;
    if (rejectionStatus === 400) throw new BadRequestError(message);
    throw new ApiError(rejectionStatus, "upload.threat_detected", message);
  }
  return new Uint8Array(await file.arrayBuffer());
}

export async function uploadFile(
  stores: Stores,
  file: File,
  options: { validate: (file: File) => string | null; rejectionStatus?: number; cacheControl?: string },
): Promise<PutResult> {
  const invalid = options.validate(file);
  if (invalid) throw new BadRequestError(invalid);
  const bytes = await readChecked(file, options.rejectionStatus);
  const key = generateStorageKey(`upload.${extensionFor(file.type)}`);
  return store(stores, key, bytes, {
    contentType: file.type,
    ...(options.cacheControl ? { cacheControl: options.cacheControl } : {}),
  });
}

export async function uploadAvatar(stores: Stores, userId: string, file: File): Promise<string> {
  const { db, storage } = stores;
  if (!AVATAR_TYPES.has(file.type)) throw new BadRequestError("Invalid file type. Allowed: JPEG, PNG, WebP.");
  if (file.size > MAX_AVATAR_BYTES) throw new BadRequestError("File too large. Max: 2MB.");
  const bytes = await readChecked(file);
  const previous = db.select({ image: user.image }).from(user).where(eq(user.id, userId)).get()?.image;
  const key = `avatars/${userId}-${uuid()}.${extensionFor(file.type)}`;
  await store(stores, key, bytes, { cacheControl: ONE_YEAR, contentType: file.type });
  const image = `${PUBLIC_PREFIX}${key}`;

  try {
    db.update(user).set({ image }).where(eq(user.id, userId)).run();
  } catch (error) {
    logger.error("Failed to update avatar in DB", { error });
    await deleteMedia(storage, [key]);
    throw new AppError(500, "internal", "Failed to update avatar");
  }

  const replaced = previous?.startsWith(`${PUBLIC_PREFIX}avatars/${userId}`)
    ? previous.slice(PUBLIC_PREFIX.length)
    : null;
  if (replaced) {
    try {
      await deleteMedia(storage, [replaced]);
    } catch (error) {
      logger.error("Failed to delete the previous avatar", { error });
    }
  }
  return image;
}

export async function ownedSession(db: Db, userId: string, sessionId: string) {
  const session = await getUploadSession(db, sessionId);
  if (!session || session["userId"] !== userId) throw new NotFoundError();
  return session;
}

export async function receiveChunk(
  db: Db,
  owner: { userId: string; sessionId: string },
  index: string | null,
  body: () => Promise<ArrayBuffer>,
) {
  const session = await ownedSession(db, owner.userId, owner.sessionId);
  const chunkIndex = index && /^\d+$/.test(index) ? Number(index) : null;
  if (chunkIndex === null || chunkIndex >= (session["totalChunks"] as number)) {
    throw new BadRequestError("Invalid chunk index");
  }
  const data = new Uint8Array(await body());
  const chunkSize = session["chunkSize"] as number;
  if (data.length > chunkSize + CHUNK_SLACK_BYTES) {
    throw new BadRequestError(`Chunk size exceeds limit of ${chunkSize} bytes`);
  }
  return recordChunk(db, { chunkIndex, sessionId: owner.sessionId }, data);
}

function detectContentType(bytes: Uint8Array, declared: string): string {
  if (!matchesMagicBytes(bytes, declared)) throw new BadRequestError("File content does not match declared type");
  const sniffed = sniffImageType(bytes.subarray(0, SNIFF_BYTES));
  if (sniffed) return sniffed;
  const start = new TextDecoder().decode(bytes.subarray(0, 512));
  if (MARKUP_TYPE.test(declared) || MARKUP_START.test(start)) {
    throw new BadRequestError("HTML, XML and SVG files are not allowed");
  }
  return "application/octet-stream";
}

function extensionOfName(fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  return SAFE_EXTENSION.test(extension) ? extension : "bin";
}

async function checkAssembled(bytes: Uint8Array, declared: { fileType: string; fileSize: number }): Promise<string> {
  if (bytes.length !== declared.fileSize) {
    throw new BadRequestError("Assembled size does not match the declared file size");
  }
  const contentType = detectContentType(bytes, declared.fileType);
  const scan = await scanBuffer(bytes);
  if (!scan.clean) throw new BadRequestError(`File rejected: threat detected (${scan.threats.join(", ")})`);
  return contentType;
}

async function storeAssembled(stores: Stores, sessionId: string, session: Record<string, unknown>) {
  const { db } = stores;
  const assembled = await assembleChunks(db, sessionId);
  if (!assembled) throw new BadRequestError("Failed to assemble chunks");

  let contentType: string;
  try {
    contentType = await checkAssembled(assembled, {
      fileSize: session["fileSize"] as number,
      fileType: session["fileType"] as string,
    });
  } catch (error) {
    await cleanupChunks(sessionId);
    throw error;
  }

  const extension = EXTENSIONS[contentType as SniffedType] ?? extensionOfName(session["fileName"] as string);
  const key = generateStorageKey(`upload.${extension}`);
  await store(stores, key, assembled, { contentType });
  await completeUploadSession(db, sessionId, key);
  await cleanupChunks(sessionId);
  return { key, size: assembled.length, success: true };
}

export async function completeUpload(stores: Stores, owner: { userId: string; sessionId: string }) {
  const { db } = stores;
  const { sessionId } = owner;
  const session = await ownedSession(db, owner.userId, sessionId);
  if (session["status"] === "expired" || (session["expiresAt"] as Date) < new Date()) {
    throw new ApiError(410, "gone", "Upload session has expired");
  }
  const status = session["status"];
  if (status !== "complete" && status !== "assembling") throw new BadRequestError("Not all chunks received yet");
  if (session["storageKey"]) throw new BadRequestError("Failed to assemble chunks");
  if (!claimAssembly(db, sessionId)) throw new ConflictError("Upload is already being completed");
  try {
    return await storeAssembled(stores, sessionId, session);
  } finally {
    releaseAssembly(db, sessionId);
  }
}
