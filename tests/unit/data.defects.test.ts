import { afterAll, describe, expect, it } from "bun:test";

import { openDatabase, transact } from "#lib/server/db/client.server.ts";
import { migrateDatabase } from "#lib/server/db/migrate.server.ts";
import { item, organization, user } from "#lib/server/db/tables/index.ts";
import { likeContains } from "#lib/server/escape-like.ts";
import { tempDirectory } from "#root/tests/db/temp-database.ts";

const directory = tempDirectory();
afterAll(directory.remove);

let sequence = 0;
function freshDatabase() {
  sequence += 1;
  const path = directory.path(`${sequence}.db`);
  migrateDatabase(path);
  const database = openDatabase(path);
  database.db.insert(user).values({ email: "a@example.test", id: "u1", name: "A" }).run();
  return database;
}

describe("data defects", () => {
  for (const id of ["c:B03", "b:B13"]) {
    it(`${id} rolls back every write of a failed multi-step change`, () => {
      const { db, close } = freshDatabase();
      expect(() =>
        transact(db, (tx) => {
          tx.insert(item).values({ name: "first", userId: "u1" }).run();
          tx.insert(item).values({ name: "orphan", userId: "missing" }).run();
        }),
      ).toThrow();
      expect(db.select().from(item).all()).toHaveLength(0);
      close();
    });
  }

  it("c:B21 allows one live organization per slug and reuses a deleted slug", () => {
    const { db, close } = freshDatabase();
    const insert = (id: string, deletedAt: Date | null) =>
      db.insert(organization).values({ deletedAt, id, name: id, ownerId: "u1", slug: "acme" }).run();
    insert("deleted", new Date(1));
    insert("live", null);
    expect(() => insert("twin", null)).toThrow();
    close();
  });

  it("c:B52 migrates an empty database", () => {
    expect(migrateDatabase(directory.path("lineage.db"))).toEqual({ kind: "migrated" });
  });

  it("b:B40 matches wildcard characters literally", () => {
    const { db, close } = freshDatabase();
    for (const name of ["100% done", "100 done", "a_b", "axb", "c\\d"]) {
      db.insert(item).values({ name, userId: "u1" }).run();
    }
    const found = (term: string) =>
      db
        .select({ name: item.name })
        .from(item)
        .where(likeContains(item.name, term))
        .all()
        .map((row) => row.name);
    expect(found("0%")).toEqual(["100% done"]);
    expect(found("a_b")).toEqual(["a_b"]);
    expect(found("c\\d")).toEqual(["c\\d"]);
    close();
  });
});
