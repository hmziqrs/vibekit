import { Database } from "bun:sqlite";
import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, readdirSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { backupDatabase } from "#root/scripts/backup.ts";

const directories: string[] = [];

function scratch(): string {
  const directory = mkdtempSync(join(tmpdir(), "vibekit-backup-"));
  directories.push(directory);
  return directory;
}

function source(directory: string): { path: string; database: Database } {
  const path = join(directory, "live.db");
  const database = new Database(path);
  database.run("PRAGMA journal_mode = WAL");
  database.run("CREATE TABLE note (body TEXT)");
  database.run("INSERT INTO note VALUES ('one')");
  return { path, database };
}

function notes(path: string): unknown[] {
  const database = new Database(path, { readonly: true });
  const rows = database.query("SELECT body FROM note ORDER BY rowid").values();
  database.close();
  return rows;
}

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe("backupDatabase", () => {
  it("copies rows still in the WAL into a file named by UTC date", () => {
    const directory = scratch();
    const { path, database } = source(directory);
    const target = backupDatabase(path, join(directory, "backups"), new Date("2026-03-04T23:30:00Z"));
    expect(target).toBe(join(directory, "backups", "2026-03-04.db"));
    expect(notes(target)).toEqual([["one"]]);
    database.close();
  });

  it("replaces the backup of the same date", () => {
    const directory = scratch();
    const { path, database } = source(directory);
    const now = new Date("2026-03-04T03:15:00Z");
    backupDatabase(path, join(directory, "backups"), now);
    database.run("INSERT INTO note VALUES ('two')");
    const target = backupDatabase(path, join(directory, "backups"), now);
    expect(notes(target)).toEqual([["one"], ["two"]]);
    expect(readdirSync(join(directory, "backups"))).toEqual(["2026-03-04.db"]);
    database.close();
  });

  it("keeps the seven newest by modification time and leaves other files", async () => {
    const directory = scratch();
    const { path, database } = source(directory);
    const backups = join(directory, "backups");
    await Bun.write(join(backups, "keep.txt"), "x");
    for (let day = 1; day <= 9; day++) {
      const target = backupDatabase(path, backups, new Date(Date.UTC(2026, 0, day)));
      utimesSync(target, day, day);
    }
    backupDatabase(path, backups, new Date(Date.UTC(2026, 0, 10)));
    const days = ["04", "05", "06", "07", "08", "09", "10"].map((day) => `2026-01-${day}.db`);
    expect(readdirSync(backups).toSorted()).toEqual([...days, "keep.txt"]);
    database.close();
  });

  it("fails without creating an empty database when the source is missing", () => {
    const directory = scratch();
    expect(() => backupDatabase(join(directory, "absent.db"), join(directory, "backups"))).toThrow();
    expect(readdirSync(directory)).toEqual(["backups"]);
    expect(readdirSync(join(directory, "backups"))).toEqual([]);
  });

  it("runs as a script from DATABASE_PATH and BACKUP_DIR", () => {
    const directory = scratch();
    const { path, database } = source(directory);
    const run = Bun.spawnSync([process.execPath, "--no-env-file", "scripts/backup.ts"], {
      env: { DATABASE_PATH: path, BACKUP_DIR: join(directory, "backups") },
    });
    expect(run.exitCode).toBe(0);
    expect(notes(run.stdout.toString().trim())).toEqual([["one"]]);
    database.close();
  });
});
