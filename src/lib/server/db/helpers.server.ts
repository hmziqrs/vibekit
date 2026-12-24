import { NotFoundError } from "#lib/server/errors.ts";
import { and, eq, sql, type InferSelectModel } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";

import type { Db } from "./client.server.ts";

export async function dbCount(db: Db, from: SQLiteTable, where?: unknown): Promise<number> {
  const q = db.select({ value: sql<number>`count(*)` }).from(from);
  const result = where ? await q.where(where as Parameters<typeof q.where>[0]) : await q;
  const [row] = result as unknown as { value: number }[];
  return row?.value ?? 0;
}

export async function findByIdOrThrow<T extends SQLiteTable>(
  db: Db,
  table: T,
  id: string,
  options?: { message?: string; where?: unknown },
): Promise<InferSelectModel<T>> {
  const baseCondition = eq((table as Record<string, unknown>)["id"] as never, id);
  const whereClause = options?.where ? and(baseCondition, options.where as never) : baseCondition;
  const row = await Promise.resolve(db.select().from(table).where(whereClause).get());
  if (!row) throw new NotFoundError(options?.message);
  return row;
}
