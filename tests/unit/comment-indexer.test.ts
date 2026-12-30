import { afterAll, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { blogPost, comment, searchContent, user } from "#lib/server/db/tables/index.ts";
import { indexComment } from "#lib/server/search/indexer.ts";
import { reindexSchema } from "#lib/domains/search/contract.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const temporary = temporaryDatabase();
afterAll(temporary.remove);
const { db } = temporary;

db.insert(user).values({ id: "user-1", name: "U", email: "u@example.test" }).run();
db.insert(blogPost).values({ id: "post-1", authorId: "user-1", title: "P", slug: "p" }).run();

type Status = "approved" | "pending" | "spam" | "rejected";

async function indexed(id: string, content: string, status: Status = "approved") {
  db.insert(comment).values({ id, postId: "post-1", authorId: "user-1", content, status }).run();
  await indexComment(db, id);
  return db.select().from(searchContent).where(eq(searchContent.entityId, id)).get();
}

describe("comment indexer", () => {
  it("comment search document structure is correct", async () => {
    const row = await indexed("c1", "This is a test comment");
    expect(row).toMatchObject({ entityType: "comment", title: "This is a test comment" });
    expect(JSON.parse(String(row?.metadata))).toMatchObject({
      authorId: "user-1",
      postId: "post-1",
      status: "approved",
    });
  });

  it.each(["pending", "spam", "rejected"] as const)("does not index a %s comment", async (status) => {
    expect(await indexed(`c-${status}`, "Hidden", status)).toBeUndefined();
  });

  it("comment title is a truncated version of content", async () => {
    expect((await indexed("c2", "A".repeat(200)))?.title).toBe("A".repeat(100));
  });

  it("comment content is truncated at 3000 chars", async () => {
    expect((await indexed("c3", "x".repeat(5000)))?.content).toHaveLength(3000);
  });

  it("reindexSchema accepts comment as entity type", () => {
    expect(reindexSchema.safeParse({ entityType: "comment" }).success).toBe(true);
  });

  it("reindexSchema accepts all entity types", () => {
    for (const entityType of ["blog_post", "comment", "item", "user"]) {
      expect(reindexSchema.safeParse({ entityType }).success).toBe(true);
    }
  });

  it("reindexSchema allows empty body (reindex all)", () => {
    expect(reindexSchema.safeParse({}).success).toBe(true);
  });

  it("comment entity type is in the search validator enum", () => {
    expect(reindexSchema.safeParse({ entityType: "invalid" }).success).toBe(false);
  });
});
