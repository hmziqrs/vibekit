import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

import { Database } from "bun:sqlite";
import { drizzle, type BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";

import * as schema from "./tables/index.ts";

export type Db = BunSQLiteDatabase<typeof schema>;

export type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];

type SyncResult<T> = T extends PromiseLike<unknown> ? never : T;

export function openSqlite(path: string): Database {
  mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path, { create: true, strict: true });
  sqlite.run("PRAGMA busy_timeout = 5000");
  sqlite.run("PRAGMA journal_mode = WAL");
  sqlite.run("PRAGMA synchronous = NORMAL");
  sqlite.run("PRAGMA foreign_keys = ON");
  return sqlite;
}

export function openDatabase(path: string): { db: Db; close(): void } {
  const sqlite = openSqlite(path);
  return { db: drizzle(sqlite, { schema }), close: () => sqlite.close() };
}

export function isDuplicate(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.message.includes("UNIQUE constraint") || isDuplicate(error.cause);
}

export function transact<T>(db: Db, body: (tx: Transaction) => SyncResult<T>): T {
  return db.transaction(body, { behavior: "immediate" });
}
