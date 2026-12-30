import { Database } from "bun:sqlite";
import { afterAll, describe, expect, it } from "bun:test";

import { migrateDatabase, MigrationRefusedError } from "#lib/server/db/migrate.server.ts";
import { tempDirectory } from "#root/tests/db/temp-database.ts";

const directory = tempDirectory();
afterAll(directory.remove);

const LEGACY_SCHEMA = [
  "CREATE TABLE user (id text PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, email_verified integer DEFAULT 0 NOT NULL, created_at integer NOT NULL, updated_at integer NOT NULL, onboarding_completed integer, onboarding_step integer)",
  "CREATE TABLE account (id text PRIMARY KEY, account_id text NOT NULL, provider_id text NOT NULL, user_id text NOT NULL REFERENCES user(id), password text, created_at integer NOT NULL, updated_at integer NOT NULL)",
  "CREATE TABLE subscription_plan (id text PRIMARY KEY, name text NOT NULL, slug text NOT NULL UNIQUE, price_in_cents integer NOT NULL, currency text NOT NULL, interval text NOT NULL)",
  "CREATE TABLE newsletter_subscriber (id text PRIMARY KEY, email text NOT NULL, status text NOT NULL, confirmation_token text NOT NULL, created_at integer NOT NULL, updated_at integer NOT NULL)",
  "CREATE TABLE search_content (entity_type text NOT NULL, entity_id text NOT NULL, title text NOT NULL, content text NOT NULL, metadata text, updated_at integer, PRIMARY KEY (entity_type, entity_id))",
  "CREATE TABLE email_queue (id text PRIMARY KEY, message text NOT NULL)",
  "INSERT INTO user VALUES ('u1', 'One', 'one@example.test', 1, 1, 1, NULL, NULL)",
  "INSERT INTO account VALUES ('a1', 'u1', 'credential', 'u1', 'hash', 1, 1)",
  "INSERT INTO account VALUES ('a2', '42', 'github', 'u1', NULL, 1, 1)",
  "INSERT INTO account VALUES ('a3', 'sub', 'google', 'u1', NULL, 1, 1)",
  "INSERT INTO subscription_plan VALUES ('plan_pro', 'Edited', 'pro', 1, 'usd', 'month')",
  "INSERT INTO newsletter_subscriber VALUES ('n1', 'two@example.test', 'confirmed', 'token-1', 1, 1)",
  "INSERT INTO search_content VALUES ('page', 'p1', 'Harbour lights', 'body', '{}', 1)",
];

function legacyDatabase(name: string, extra: string[] = []): string {
  const path = directory.path(name);
  const sqlite = new Database(path, { create: true });
  for (const statement of [...LEGACY_SCHEMA, ...extra]) sqlite.run(statement);
  sqlite.close();
  return path;
}

function rows<T>(path: string, query: string): T[] {
  const sqlite = new Database(path, { readwrite: true });
  try {
    return sqlite.query<T, []>(query).all();
  } finally {
    sqlite.close();
  }
}

describe("migrateDatabase", () => {
  it("builds an empty database and is repeatable", () => {
    const path = directory.path("empty.db");
    expect(migrateDatabase(path)).toEqual({ kind: "migrated" });
    expect(migrateDatabase(path)).toEqual({ kind: "migrated" });
    expect(rows(path, "SELECT id FROM subscription_plan")).toHaveLength(2);
    expect(rows(path, "SELECT 1 FROM __drizzle_migrations")).toHaveLength(5);
  });

  it("keeps the audit log append only", () => {
    const path = directory.path("audit.db");
    migrateDatabase(path);
    const sqlite = new Database(path);
    sqlite.run("INSERT INTO audit_log (id, action, entity_type, entity_id) VALUES ('1', 'a', 'b', 'c')");
    expect(() => sqlite.run("UPDATE audit_log SET action = 'x'")).toThrow("cannot be modified");
    expect(() => sqlite.run("DELETE FROM audit_log")).toThrow("cannot be deleted");
    sqlite.close();
  });

  it("adopts a database from before the baseline and keeps the original", () => {
    const path = legacyDatabase("legacy.db");
    const result = migrateDatabase(path);
    if (result.kind !== "adopted") throw new Error("not adopted");

    expect(result.rows).toEqual({
      account: 3,
      newsletter_subscriber: 1,
      search_content: 1,
      subscription_plan: 1,
      user: 1,
    });
    expect(rows(path, "SELECT provider_id AS provider, account_id AS account FROM account ORDER BY id")).toEqual([
      { provider: "credential", account: "u1" },
      { provider: "github", account: "42" },
      { provider: "google", account: "sub" },
    ]);
    expect(rows(path, "SELECT 1 FROM pragma_table_info('account') WHERE name = 'issuer'")).toHaveLength(0);
    expect(rows(path, "SELECT onboarding_completed AS done, onboarding_step AS step FROM user")).toEqual([
      { done: 0, step: 0 },
    ]);
    expect(rows(path, "SELECT name FROM subscription_plan")).toEqual([{ name: "Edited" }]);
    expect(rows(path, "SELECT unsubscribe_token AS token FROM newsletter_subscriber")).toEqual([{ token: "token-1" }]);
    expect(rows(path, "SELECT rowid FROM search_index WHERE search_index MATCH 'harbour'")).toHaveLength(1);
    expect(rows(result.backupPath, "SELECT 1 FROM account")).toHaveLength(3);
    expect(migrateDatabase(path)).toEqual({ kind: "migrated" });
  });

  it("adopts a database that still has the retired account issuer column", () => {
    const path = legacyDatabase("issuer.db", [
      "ALTER TABLE account ADD COLUMN issuer text",
      "UPDATE account SET issuer = 'local:credential'",
    ]);
    expect(migrateDatabase(path).kind).toBe("adopted");
    expect(rows(path, "SELECT 1 FROM account")).toHaveLength(3);
  });

  it("refuses to drop rows that have no destination", () => {
    const path = legacyDatabase("queued.db", ["INSERT INTO email_queue VALUES ('e1', '{}')"]);
    expect(() => migrateDatabase(path)).toThrow(MigrationRefusedError);
    expect(rows(path, "SELECT 1 FROM email_queue")).toHaveLength(1);
    expect(rows(path, "SELECT 1 FROM sqlite_master WHERE name = '__drizzle_migrations'")).toHaveLength(0);
  });

  it("refuses to drop column values that have no destination", () => {
    const path = legacyDatabase("column.db", [
      "ALTER TABLE user ADD COLUMN nickname text",
      "UPDATE user SET nickname = 'n'",
    ]);
    expect(() => migrateDatabase(path)).toThrow("user.nickname");
  });

  it("refuses a database it did not create", () => {
    const path = directory.path("foreign.db");
    const sqlite = new Database(path, { create: true });
    sqlite.run("CREATE TABLE other (id integer)");
    sqlite.close();
    expect(() => migrateDatabase(path)).toThrow(MigrationRefusedError);
  });
});
