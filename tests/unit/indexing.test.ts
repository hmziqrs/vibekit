import { afterAll, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { blogPost, item, searchContent, user } from "#lib/server/db/tables/index.ts";
import { indexBlogPost, indexItem } from "#lib/server/search/indexer.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const temporary = temporaryDatabase();
afterAll(temporary.remove);
const { db } = temporary;

db.insert(user).values({ id: "author", name: "A", email: "a@example.test" }).run();

type Post = Partial<typeof blogPost.$inferInsert> & { id: string };

const document = (entityId: string) =>
  db.select().from(searchContent).where(eq(searchContent.entityId, entityId)).get();

async function post({ id, ...fields }: Post) {
  db.insert(blogPost)
    .values({ id, authorId: "author", title: "Test Post", slug: id, status: "published", ...fields })
    .run();
  await indexBlogPost(db, id);
  return document(id);
}

describe("blog documents", () => {
  it("joins excerpt and body and keeps slug and status", async () => {
    const row = await post({ id: "full", excerpt: "A test post", contentBody: "<p>Hello world</p>" });
    expect(row).toMatchObject({
      entityType: "blog_post",
      title: "Test Post",
      content: "A test post\n<p>Hello world</p>",
    });
    expect(JSON.parse(String(row?.metadata))).toMatchObject({ slug: "full", status: "published" });
  });

  it("keeps an empty side when excerpt or body is missing", async () => {
    expect((await post({ id: "no-excerpt", contentBody: "Body" }))?.content).toBe("\nBody");
    expect((await post({ id: "no-body", excerpt: "Intro" }))?.content).toBe("Intro\n");
    expect((await post({ id: "empty" }))?.content).toBe("\n");
  });

  it("truncates content to 5000 chars", async () => {
    expect((await post({ id: "long", contentBody: "x".repeat(10_000) }))?.content).toHaveLength(5000);
  });

  it.each(["draft", "scheduled", "archived"] as const)("does not index a %s post", async (status) => {
    expect(await post({ id: status, status })).toBeUndefined();
  });
});

describe("item documents", () => {
  async function row(id: string, description: string | null, status: "active" | "archived" = "active") {
    db.insert(item).values({ id, userId: "author", name: "Test Item", description, status }).run();
    await indexItem(db, id);
    return document(id);
  }

  it("indexes name, description and status", async () => {
    const indexed = await row("item-1", "A test item");
    expect(indexed).toMatchObject({ entityType: "item", title: "Test Item", content: "A test item" });
    expect(JSON.parse(String(indexed?.metadata))).toMatchObject({ status: "active" });
  });

  it("stores empty content for a null description", async () => {
    expect((await row("item-2", null))?.content).toBe("");
  });

  it("does not index an archived item", async () => {
    expect(await row("item-3", "old", "archived")).toBeUndefined();
  });
});
