import { Database } from "bun:sqlite";
import { mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

export const KEPT_BACKUPS = 7;

function prune(backupDir: string): void {
  const backups = readdirSync(backupDir)
    .filter((name) => name.endsWith(".db"))
    .map((name) => ({ path: join(backupDir, name), modified: statSync(join(backupDir, name)).mtimeMs }))
    .toSorted((left, right) => right.modified - left.modified);
  for (const { path } of backups.slice(KEPT_BACKUPS)) rmSync(path);
}

export function backupDatabase(databasePath: string, backupDir: string, now: Date = new Date()): string {
  mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  const target = join(backupDir, `${now.toISOString().slice(0, 10)}.db`);
  const partial = `${target}.partial`;
  rmSync(partial, { force: true });
  const source = new Database(databasePath, { readwrite: true });
  try {
    source.run("PRAGMA busy_timeout = 5000");
    source.run("VACUUM INTO ?", [partial]);
  } finally {
    source.close();
  }
  renameSync(partial, target);
  prune(backupDir);
  return target;
}

if (import.meta.main) {
  const { DATABASE_PATH: databasePath, BACKUP_DIR: backupDir } = process.env;
  if (!databasePath || !backupDir) throw new Error("DATABASE_PATH and BACKUP_DIR are required");
  process.stdout.write(`${backupDatabase(databasePath, backupDir)}\n`);
}
