import { and, asc, desc, eq, isNull, isNotNull, lt } from "drizzle-orm";
import type { z } from "zod/v4";

import { writeAuditLog } from "#lib/server/audit.ts";
import { type Db, transact } from "#lib/server/db/client.server.ts";
import { dbCount } from "#lib/server/db/helpers.server.ts";
import { item } from "#lib/server/db/tables/index.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { NotFoundError } from "#lib/server/errors.ts";
import { likeContains } from "#lib/server/escape-like.ts";
import { createLogger } from "#lib/server/logger.ts";

import type { createItemSchema, UpdateItemInput } from "./contract.ts";

const logger = createLogger("items");

const view = {
  createdAt: item.createdAt,
  description: item.description,
  id: item.id,
  name: item.name,
  status: item.status,
  updatedAt: item.updatedAt,
};

const SORT_COLUMNS = {
  createdAt: item.createdAt,
  name: item.name,
  status: item.status,
  updatedAt: item.updatedAt,
} as const;

interface ItemQuery {
  status?: string | undefined;
  search?: string | undefined;
  sort?: string | undefined;
  page: number;
  limit: number;
}

interface ItemTarget {
  userId: string;
  id: string;
}

function live({ userId, id }: ItemTarget) {
  return and(eq(item.id, id), eq(item.userId, userId), isNull(item.deletedAt));
}

export async function listItems(db: Db, userId: string, { status, search, sort = "", page, limit }: ItemQuery) {
  const conditions = [eq(item.userId, userId), isNull(item.deletedAt)];
  if (status === "active" || status === "archived") conditions.push(eq(item.status, status));
  const term = search?.trim();
  if (term) conditions.push(likeContains(item.name, term));
  const where = and(...conditions);

  const key = sort.replace(/^-/, "");
  const column = Object.hasOwn(SORT_COLUMNS, key) ? SORT_COLUMNS[key as keyof typeof SORT_COLUMNS] : item.createdAt;
  const items = db
    .select(view)
    .from(item)
    .where(where)
    .orderBy(sort.startsWith("-") ? desc(column) : asc(column))
    .limit(limit)
    .offset((page - 1) * limit)
    .all();
  return { items, page, total: await dbCount(db, item, where) };
}

export function findItem(db: Db, target: ItemTarget) {
  const row = db.select(view).from(item).where(live(target)).get();
  if (!row) throw new NotFoundError();
  return row;
}

async function syncSearch({ search }: Deps, row: ReturnType<typeof findItem>): Promise<void> {
  try {
    if (row.status === "archived") {
      await search.delete(row.id, "item");
      return;
    }
    await search.index({
      content: row.description ?? "",
      entityId: row.id,
      entityType: "item",
      metadata: { status: row.status },
      title: row.name,
    });
  } catch (error) {
    logger.error("Search index failed", { error, itemId: row.id });
  }
}

export async function createItem(deps: Deps, userId: string, input: z.infer<typeof createItemSchema>) {
  const row = deps.db
    .insert(item)
    .values({ description: input.description ?? null, name: input.name, userId })
    .returning(view)
    .get();
  await writeAuditLog(deps.db, {
    action: "item.create",
    entityId: row.id,
    entityType: "item",
    metadata: { name: row.name },
    userId,
  });
  await syncSearch(deps, row);
  return row;
}

export async function updateItem(deps: Deps, target: ItemTarget, { name, description, status }: UpdateItemInput) {
  const row = deps.db
    .update(item)
    .set({
      updatedAt: new Date(),
      ...(name === undefined ? {} : { name }),
      ...(description === undefined ? {} : { description }),
      ...(status === undefined ? {} : { status }),
    })
    .where(live(target))
    .returning(view)
    .get();
  if (!row) throw new NotFoundError();
  await writeAuditLog(deps.db, {
    action: "item.update",
    entityId: row.id,
    entityType: "item",
    metadata: { name: row.name, status: row.status },
    userId: target.userId,
  });
  await syncSearch(deps, row);
  return row;
}

export async function deleteItem(deps: Deps, target: ItemTarget): Promise<void> {
  const row = deps.db
    .update(item)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(live(target))
    .returning(view)
    .get();
  if (!row) throw new NotFoundError();
  await writeAuditLog(deps.db, {
    action: "item.delete",
    entityId: row.id,
    entityType: "item",
    metadata: { name: row.name },
    userId: target.userId,
  });
  try {
    await deps.search.delete(row.id, "item");
  } catch (error) {
    logger.error("Search deindex failed", { error, itemId: row.id });
  }
}

export function purgeDeletedItems(db: Db, cutoff: Date): number {
  return transact(db, (tx) =>
    tx
      .delete(item)
      .where(and(isNotNull(item.deletedAt), lt(item.deletedAt, cutoff)))
      .returning({ id: item.id })
      .all(),
  ).length;
}
