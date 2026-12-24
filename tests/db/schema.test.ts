import type { Database } from "bun:sqlite";
import { afterAll, describe, expect, it } from "bun:test";

import { openSqlite } from "#lib/server/db/client.server.ts";
import { migrateDatabase } from "#lib/server/db/migrate.server.ts";
import { tempDirectory } from "#root/tests/db/temp-database.ts";

const directory = tempDirectory();
const path = directory.path("schema.db");
migrateDatabase(path);
const sqlite: Database = openSqlite(path);
afterAll(() => {
  sqlite.close();
  directory.remove();
});

function names(query: string): string[] {
  return sqlite
    .query<{ name: string }, []>(query)
    .all()
    .map((row) => row.name);
}

describe("baseline schema", () => {
  it("has the query indexes", () => {
    const indexes = names("SELECT name FROM sqlite_master WHERE type = 'index'");
    for (const index of [
      "contact_submission_created_idx",
      "item_user_deleted_idx",
      "audit_log_action_created_idx",
      "blog_post_status_deleted_published_idx",
      "blog_post_deleted_idx",
      "blog_post_tag_post_id_idx",
      "blog_post_tag_tag_id_idx",
    ])
      expect(indexes).toContain(index);
  });

  it("has the blog section and profile columns", () => {
    expect(names("SELECT name FROM pragma_table_info('blog_section')")).toContain("sort_order");
    expect(names("SELECT name FROM pragma_table_info('blog_post')")).toContain("section_id");
    expect(names("SELECT name FROM pragma_table_info('user')")).toContain("profile_slug");
  });

  it("has strict job tables and no retired queue table", () => {
    const tables = names("SELECT name FROM pragma_table_list WHERE strict = 1");
    expect(tables).toContain("job");
    expect(tables).toContain("schedule");
    expect(names("SELECT name FROM sqlite_master WHERE type = 'table'")).not.toContain("email_queue");
  });

  it("keeps the search index in step with its content table", () => {
    const match = () =>
      sqlite.query("SELECT rowid FROM search_index WHERE search_index MATCH ?").all('"lighthouse"*').length;
    sqlite.run(
      "INSERT INTO search_content (entity_type, entity_id, title, content) VALUES ('page', '1', 'Lighthouse', 'x')",
    );
    expect(match()).toBe(1);
    sqlite.run("UPDATE search_content SET title = 'Pier'");
    expect(match()).toBe(0);
    sqlite.run("DELETE FROM search_content");
    expect(() =>
      sqlite.run("INSERT INTO search_index (search_index, rank) VALUES ('integrity-check', 1)"),
    ).not.toThrow();
  });
});
