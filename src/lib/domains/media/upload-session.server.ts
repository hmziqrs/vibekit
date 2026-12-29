import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { Db } from "#lib/server/db/client.server.ts";
import { uploadSession } from "#lib/server/db/tables/index.ts";
import { BadRequestError, ConflictError, NotFoundError } from "#lib/server/errors.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { createLogger } from "#lib/server/logger.ts";
import { uuid } from "#lib/server/uuid.ts";
import { and, desc, eq, isNull, lt, or, sql } from "drizzle-orm";

const logger = createLogger("uploads");

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const ASSEMBLY_LEASE_MS = 5 * 60 * 1000;
const MAX_FILE_SIZE = 500 * 1024 * 1024;
const MIN_CHUNK_SIZE = 1024 * 1024;
const MAX_CHUNK_SIZE = 50 * 1024 * 1024;

function chunkDirectory(sessionId: string): string {
  return join(Bun.env["CHUNK_TEMP_DIR"] ?? "data/chunks", sessionId);
}

export async function createUploadSession(
  db: Db,
  input: {
    chunkSize: number;
    fileName: string;
    fileSize: number;
    fileType: string;
    userId: string;
  },
) {
  if (input.fileSize > MAX_FILE_SIZE) {
    throw new Error(`File size exceeds maximum of ${MAX_FILE_SIZE / 1024 / 1024}MB`);
  }
  if (input.chunkSize < MIN_CHUNK_SIZE || input.chunkSize > MAX_CHUNK_SIZE) {
    throw new Error(
      `Chunk size must be between ${MIN_CHUNK_SIZE / 1024 / 1024}MB and ${MAX_CHUNK_SIZE / 1024 / 1024}MB`,
    );
  }

  const totalChunks = Math.ceil(input.fileSize / input.chunkSize);
  const id = uuid();
  const now = new Date();

  await db.insert(uploadSession).values({
    chunkSize: input.chunkSize,
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    fileName: input.fileName,
    fileSize: input.fileSize,
    fileType: input.fileType,
    id,
    status: "pending",
    totalChunks,
    userId: input.userId,
  });

  return {
    chunkSize: input.chunkSize,
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    id,
    totalChunks,
  };
}

export async function getUploadSession(db: Db, sessionId: string) {
  const rows = await db.select().from(uploadSession).where(eq(uploadSession.id, sessionId));
  return (rows[0] as Record<string, unknown> | undefined) ?? null;
}

export async function recordChunk(db: Db, input: { sessionId: string; chunkIndex: number }, chunkData?: Uint8Array) {
  const { sessionId, chunkIndex } = input;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sessionId)) {
    throw new BadRequestError("Invalid session ID format");
  }
  const session = await getUploadSession(db, sessionId);
  if (!session) throw new NotFoundError("Upload session not found");
  const expiresAt = session.expiresAt as Date | undefined;
  if (session.status === "expired" || (expiresAt && expiresAt < new Date())) {
    throw new ApiError(410, "gone", "Upload session has expired");
  }
  if (session.status === "complete" || session.status === "assembling")
    throw new ConflictError("Upload session already completed");

  const totalChunks = session.totalChunks as number;
  const receivedChunks = (session.receivedChunks as number[]) ?? [];
  if (receivedChunks.includes(chunkIndex)) return { complete: false, receivedChunks, totalChunks };

  if (chunkData) {
    const sessionDir = chunkDirectory(sessionId);
    await mkdir(sessionDir, { recursive: true });
    await writeFile(join(sessionDir, `${chunkIndex}.chunk`), chunkData);
  }

  const merged = sql`(select value from json_each(coalesce(${uploadSession.receivedChunks}, '[]')) union select ${chunkIndex})`;
  await db
    .update(uploadSession)
    .set({
      receivedChunks: sql`(select json_group_array(value) from (select value from ${merged} order by value))`,
      status: sql`case when (select count(*) from ${merged}) >= ${uploadSession.totalChunks} then 'complete' else 'uploading' end`,
      updatedAt: new Date(),
    })
    .where(eq(uploadSession.id, sessionId));

  const current = await getUploadSession(db, sessionId);
  const stored = (current?.receivedChunks as number[] | undefined) ?? [];
  const updatedChunks = [...new Set([...stored, chunkIndex])].toSorted((a, b) => a - b);
  return { complete: updatedChunks.length >= totalChunks, receivedChunks: updatedChunks, totalChunks };
}

export function claimAssembly(db: Db, sessionId: string): boolean {
  const abandoned = and(
    eq(uploadSession.status, "assembling"),
    lt(uploadSession.updatedAt, new Date(Date.now() - ASSEMBLY_LEASE_MS)),
  );
  const claimed = db
    .update(uploadSession)
    .set({ status: "assembling", updatedAt: new Date() })
    .where(
      and(
        eq(uploadSession.id, sessionId),
        isNull(uploadSession.storageKey),
        or(eq(uploadSession.status, "complete"), abandoned),
      ),
    )
    .returning({ id: uploadSession.id })
    .all();
  return claimed.length > 0;
}

export function releaseAssembly(db: Db, sessionId: string): void {
  db.update(uploadSession)
    .set({ status: "complete", updatedAt: new Date() })
    .where(and(eq(uploadSession.id, sessionId), eq(uploadSession.status, "assembling")))
    .run();
}

export async function completeUploadSession(db: Db, sessionId: string, storageKey: string) {
  await db
    .update(uploadSession)
    .set({ status: "complete", storageKey, updatedAt: new Date() })
    .where(eq(uploadSession.id, sessionId));
}

export async function listUploadSessions(db: Db, userId: string, options?: { status?: string }) {
  const conditions = [eq(uploadSession.userId, userId)];
  if (options?.status) {
    conditions.push(
      eq(uploadSession.status, options.status as "complete" | "expired" | "failed" | "pending" | "uploading"),
    );
  }
  return db
    .select()
    .from(uploadSession)
    .where(and(...conditions))
    .orderBy(desc(uploadSession.createdAt));
}

export async function deleteUploadSession(db: Db, sessionId: string) {
  await db.delete(uploadSession).where(eq(uploadSession.id, sessionId));
}

export function getUploadProgress(session: Record<string, unknown>) {
  const received = (session.receivedChunks as number[]) ?? [];
  const total = session.totalChunks as number;
  return {
    percent: total > 0 ? Math.round((received.length / total) * 100) : 0,
    receivedChunks: received.length,
    totalChunks: total,
  };
}

export async function assembleChunks(db: Db, sessionId: string): Promise<Uint8Array | null> {
  const session = await getUploadSession(db, sessionId);
  if (!session || (session.status !== "complete" && session.status !== "assembling")) return null;

  const receivedChunks = (session.receivedChunks as number[]) ?? [];
  const sessionDir = chunkDirectory(sessionId);

  let parts: Uint8Array[];
  try {
    parts = await Promise.all(receivedChunks.map((index) => readFile(join(sessionDir, `${index}.chunk`))));
  } catch {
    return null;
  }

  const totalLength = parts.reduce((sum, p) => sum + p.length, 0);
  const assembled = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of parts) {
    assembled.set(part, offset);
    offset += part.length;
  }

  return assembled;
}

export async function purgeAbandonedUploads(db: Db, now: Date): Promise<number> {
  const abandoned = await db
    .select({ id: uploadSession.id })
    .from(uploadSession)
    .where(
      and(isNull(uploadSession.storageKey), lt(uploadSession.expiresAt, new Date(now.getTime() - ASSEMBLY_LEASE_MS))),
    );
  let purged = 0;
  for (const { id } of abandoned) {
    if (!(await cleanupChunks(id))) continue;
    await deleteUploadSession(db, id);
    purged += 1;
  }
  return purged;
}

export async function cleanupChunks(sessionId: string): Promise<boolean> {
  const sessionDir = chunkDirectory(sessionId);
  try {
    await rm(sessionDir, { force: true, recursive: true });
    return true;
  } catch (error) {
    logger.error("Upload chunks could not be removed", { error, sessionId });
    return false;
  }
}
