import { copyFileSync, existsSync, renameSync, rmSync } from "node:fs";

import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";

import { openSqlite } from "./client.server.ts";

export type MigrationResult =
  { kind: "migrated" } | { kind: "adopted"; backupPath: string; damaged: boolean; rows: Record<string, number> };

export class MigrationRefusedError extends Error {
  override name = "MigrationRefusedError";
}

type Column = { name: string; notnull: number; dflt_value: string | null };

const SIDE_FILES = ["-wal", "-shm"];

const COPY_EXPRESSIONS: Record<string, string> = {
  "organization_invitation.email": "lower(email)",
};

const BACKFILL_EXPRESSIONS: Record<string, string> = {
  "account.issuer": `CASE provider_id
    WHEN 'credential' THEN 'local:credential'
    WHEN 'google' THEN 'https://accounts.google.com'
    ELSE 'local:oauth:' || provider_id END`,
  "newsletter_subscriber.unsubscribe_token": "confirmation_token",
  "search_content.id": "rowid",
};

function quote(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

function read<T>(sqlite: Database, query: string, ...parameters: (string | number)[]): T[] {
  const statement = sqlite.prepare<T, (string | number)[]>(query);
  try {
    return statement.all(...parameters);
  } finally {
    statement.finalize();
  }
}

function tableNames(sqlite: Database, schema = "main"): string[] {
  return read<{ name: string }>(sqlite, `SELECT name FROM ${schema}.sqlite_master WHERE type = 'table' ORDER BY name`)
    .map((row) => row.name)
    .filter((name) => !name.startsWith("sqlite_") && !name.startsWith("search_index") && !name.startsWith("_"))
    .filter((name) => name !== "d1_migrations");
}

function columnsOf(sqlite: Database, schema: string, table: string): Column[] {
  const query = 'SELECT name, "notnull", dflt_value FROM pragma_table_info(?, ?)';
  return read<Column>(sqlite, query, table, schema);
}

function countRows(sqlite: Database, source: string, where = ""): number {
  return read<{ n: number }>(sqlite, `SELECT count(*) AS n FROM ${source} ${where}`)[0]?.n ?? 0;
}

function needsAdoption(path: string, migrationsFolder: string): boolean {
  if (!existsSync(path)) return false;
  const sqlite = new Database(path, { readwrite: true });
  try {
    const found = read<{ name: string }>(sqlite, "SELECT name FROM sqlite_master WHERE type = 'table'");
    const names = new Set(found.map((row) => row.name));
    const baseline = readMigrationFiles({ migrationsFolder })[0];
    if (names.has("__drizzle_migrations")) {
      const query = "SELECT 1 FROM __drizzle_migrations WHERE created_at = ?";
      if (read(sqlite, query, baseline?.folderMillis ?? 0).length > 0) return false;
    }
    if (tableNames(sqlite).length === 0) return false;
    if (names.has("user") && names.has("account")) return true;
    throw new MigrationRefusedError(`${path} holds tables this application did not create`);
  } finally {
    sqlite.close();
  }
}

function applyMigrations(path: string, migrationsFolder: string): void {
  const sqlite = openSqlite(path);
  try {
    migrate(drizzle(sqlite), { migrationsFolder });
  } finally {
    sqlite.close();
  }
}

function copyTable(sqlite: Database, table: string): number {
  const source = `legacy.${quote(table)} NOT INDEXED`;
  const oldColumns = new Set(columnsOf(sqlite, "legacy", table).map((column) => column.name));
  const newColumns = columnsOf(sqlite, "main", table);
  const dropped = [...oldColumns].filter((name) => !newColumns.some((column) => column.name === name));
  for (const name of dropped) {
    const lost = countRows(sqlite, source, `WHERE ${quote(name)} IS NOT NULL`);
    if (lost > 0) throw new MigrationRefusedError(`${table}.${name} has ${lost} values and no destination`);
  }

  const targets: string[] = [];
  const values: string[] = [];
  for (const column of newColumns) {
    const key = `${table}.${column.name}`;
    let value = oldColumns.has(column.name) ? (COPY_EXPRESSIONS[key] ?? quote(column.name)) : BACKFILL_EXPRESSIONS[key];
    if (value === undefined) continue;
    if (column.notnull && column.dflt_value !== null) value = `coalesce(${value}, ${column.dflt_value})`;
    targets.push(quote(column.name));
    values.push(value);
  }

  sqlite.run(`INSERT INTO main.${quote(table)} (${targets.join(", ")}) SELECT ${values.join(", ")} FROM ${source}`);
  const expected = countRows(sqlite, source);
  const copied = countRows(sqlite, `main.${quote(table)}`);
  if (copied !== expected) throw new MigrationRefusedError(`${table}: copied ${copied} of ${expected} rows`);
  return copied;
}

function copyLegacy(sqlite: Database): Record<string, number> {
  const targets = new Set(tableNames(sqlite));
  const sources = tableNames(sqlite, "legacy");
  for (const table of sources.filter((name) => !targets.has(name))) {
    const lost = countRows(sqlite, `legacy.${quote(table)} NOT INDEXED`);
    if (lost > 0) throw new MigrationRefusedError(`${table} has ${lost} rows and no destination`);
  }
  if (sources.includes("subscription_plan")) sqlite.run("DELETE FROM main.subscription_plan");

  const rows: Record<string, number> = {};
  for (const table of sources.filter((name) => targets.has(name))) rows[table] = copyTable(sqlite, table);

  const violations = read(sqlite, "PRAGMA main.foreign_key_check").length;
  if (violations > 0) throw new MigrationRefusedError(`${violations} foreign key violations`);
  return rows;
}

function adopt(path: string, migrationsFolder: string): MigrationResult {
  const staging = `${path}.adopting`;
  const removeStaging = () => {
    for (const suffix of ["", ...SIDE_FILES]) rmSync(staging + suffix, { force: true });
  };
  removeStaging();

  const sqlite = new Database(staging, { create: true, strict: true });
  let rows: Record<string, number>;
  let damaged: boolean;
  try {
    migrate(drizzle(sqlite), { migrationsFolder });
    sqlite.run("PRAGMA foreign_keys = OFF");
    sqlite.run("ATTACH DATABASE ? AS legacy", [path]);
    const [check] = read<{ integrity_check: string }>(sqlite, "PRAGMA legacy.integrity_check(1)");
    damaged = check?.integrity_check !== "ok";
    rows = sqlite.transaction(() => copyLegacy(sqlite)).immediate();
    const [checkpoint] = read<{ busy: number }>(sqlite, "PRAGMA legacy.wal_checkpoint(TRUNCATE)");
    if (checkpoint?.busy) throw new MigrationRefusedError(`${path} is in use; stop the application first`);
    sqlite.run("DETACH DATABASE legacy");
  } catch (error) {
    sqlite.close();
    removeStaging();
    throw error;
  }
  sqlite.close();

  const backupPath = `${path}.legacy-${Date.now()}`;
  copyFileSync(path, backupPath);
  for (const suffix of SIDE_FILES) rmSync(path + suffix, { force: true });
  renameSync(staging, path);
  removeStaging();
  return { kind: "adopted", backupPath, damaged, rows };
}

export function migrateDatabase(path: string, migrationsFolder = "./drizzle"): MigrationResult {
  if (needsAdoption(path, migrationsFolder)) return adopt(path, migrationsFolder);
  applyMigrations(path, migrationsFolder);
  return { kind: "migrated" };
}
