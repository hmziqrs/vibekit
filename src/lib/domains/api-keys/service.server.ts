import { and, desc, eq, isNotNull, isNull, or, sql, lt } from "drizzle-orm";

import { endRotationGrace, hashKey, liveKeyMatching } from "./keys.server.ts";
import { transact, type Db, type Transaction } from "#lib/server/db/client.server.ts";
import { apiKey, apiKeyUsageLog, user } from "#lib/server/db/tables/index.ts";
import { likeContains } from "#lib/server/escape-like.ts";
import { uuid } from "#lib/server/uuid.ts";

export {
  createApiKey,
  deleteApiKey,
  getApiKeyUsage,
  hasScope,
  listApiKeys,
  revokeApiKey,
  rotateApiKey,
  updateApiKey,
} from "./keys.server.ts";

interface ActiveApiKey {
  id: string;
  userId: string;
  role: "user" | "admin";
  scopes: string[];
  rateLimit: number | null;
}

export async function findActiveApiKey(db: Db, token: string): Promise<ActiveApiKey | null> {
  const keyHash = await hashKey(token);
  const row = db
    .select({
      id: apiKey.id,
      userId: apiKey.userId,
      scopes: apiKey.scopes,
      rateLimit: apiKey.rateLimit,
      expiresAt: apiKey.expiresAt,
      role: user.role,
      status: user.status,
      deletedAt: user.deletedAt,
    })
    .from(apiKey)
    .innerJoin(user, eq(apiKey.userId, user.id))
    .where(liveKeyMatching(keyHash))
    .get();
  if (!row || (row.expiresAt && row.expiresAt < new Date())) return null;
  if (row.deletedAt || (row.status ?? "active") !== "active") return null;
  endRotationGrace(db, row.id, keyHash);
  return {
    id: row.id,
    userId: row.userId,
    role: row.role === "admin" ? "admin" : "user",
    scopes: row.scopes,
    rateLimit: row.rateLimit,
  };
}

interface ApiKeyUse {
  apiKeyId: string;
  endpoint: string;
  method: string;
  statusCode: number;
  userAgent: string | null;
  ipAddress: string;
}

export function recordApiKeyUse(db: Db, input: ApiKeyUse): void {
  const now = new Date();
  transact(db, (tx) => {
    tx.update(apiKey)
      .set({ lastUsedAt: now, requestCount: sql`${apiKey.requestCount} + 1` })
      .where(eq(apiKey.id, input.apiKeyId))
      .run();
    tx.insert(apiKeyUsageLog)
      .values({ ...input, id: uuid(), createdAt: now })
      .run();
  });
}

export function listAllApiKeys(
  db: Db,
  { search, status, limit, offset }: { search?: string; status?: string; limit: number; offset: number },
) {
  const conditions = [];
  if (search) conditions.push(or(likeContains(apiKey.name, search), likeContains(user.name, search)));
  if (status === "active") conditions.push(isNull(apiKey.revokedAt));
  if (status === "revoked") conditions.push(isNotNull(apiKey.revokedAt));
  const where = and(...conditions);
  const keys = db
    .select({
      createdAt: apiKey.createdAt,
      expiresAt: apiKey.expiresAt,
      id: apiKey.id,
      keyPrefix: apiKey.keyPrefix,
      lastUsedAt: apiKey.lastUsedAt,
      name: apiKey.name,
      rateLimit: apiKey.rateLimit,
      requestCount: apiKey.requestCount,
      revokedAt: apiKey.revokedAt,
      scopes: apiKey.scopes,
      userEmail: user.email,
      userName: user.name,
    })
    .from(apiKey)
    .innerJoin(user, eq(apiKey.userId, user.id))
    .where(where)
    .orderBy(desc(apiKey.createdAt))
    .limit(limit)
    .offset(offset)
    .all();
  const counted = db
    .select({ count: sql<number>`count(*)` })
    .from(apiKey)
    .innerJoin(user, eq(apiKey.userId, user.id))
    .where(where)
    .get();
  return { keys, total: counted?.count ?? 0 };
}

export function findAnyApiKey(db: Db, id: string) {
  return db.select({ name: apiKey.name, userId: apiKey.userId }).from(apiKey).where(eq(apiKey.id, id)).get();
}

export function revokeAnyApiKey(db: Db, id: string): void {
  db.update(apiKey).set({ revokedAt: new Date() }).where(eq(apiKey.id, id)).run();
}

export function deleteAnyApiKey(db: Db, id: string): void {
  db.delete(apiKey).where(eq(apiKey.id, id)).run();
}

export function deleteUserKeys(tx: Transaction, userId: string): void {
  tx.delete(apiKey).where(eq(apiKey.userId, userId)).run();
}

export function purgeExpiredKeys(db: Db, now: Date): number {
  return transact(db, (tx) =>
    tx
      .delete(apiKey)
      .where(and(isNotNull(apiKey.expiresAt), lt(apiKey.expiresAt, now)))
      .returning({ id: apiKey.id })
      .all(),
  ).length;
}
