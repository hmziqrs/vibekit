import { deps } from "#root/tests/http/gateway-harness.ts";
import { Browser, PASSWORD, uniqueEmail } from "#root/tests/http/auth-client.ts";
import { describe, expect, it } from "bun:test";
import { and, eq, sql } from "drizzle-orm";

import { searchContent, user } from "#lib/server/db/tables/index.ts";

async function signUp(email: string) {
  return new Browser().post("/api/auth/sign-up/email", { name: "Test Person", email, password: PASSWORD });
}

const userId = (email: string) => deps.db.select().from(user).where(eq(user.email, email)).get()?.id ?? "";
const indexRows = (id: string) =>
  deps.db
    .select()
    .from(searchContent)
    .where(and(eq(searchContent.entityType, "user"), eq(searchContent.entityId, id)))
    .all();

describe("user indexing at sign-up", () => {
  it("indexes the new user", async () => {
    const email = uniqueEmail();

    expect((await signUp(email)).status).toBe(200);

    expect(indexRows(userId(email))).toHaveLength(1);
    expect(indexRows(userId(email))[0]?.title).toBe("Test Person");
  });

  it("still creates the account when indexing fails", async () => {
    deps.db.run(
      sql.raw(
        "CREATE TRIGGER refuse_index BEFORE INSERT ON search_content BEGIN SELECT RAISE(ABORT, 'index down'); END",
      ),
    );
    const email = uniqueEmail();

    const response = await signUp(email);
    deps.db.run(sql.raw("DROP TRIGGER refuse_index"));

    expect(response.status).toBe(200);
    expect(userId(email)).not.toBe("");
    expect(indexRows(userId(email))).toHaveLength(0);
  });
});
