import { afterAll, beforeEach, describe, expect, it } from "bun:test";
import { eq, sql } from "drizzle-orm";

import { blogPost, item, searchContent, user } from "#lib/server/db/tables/index.ts";
import {
  deindexEntity,
  indexBlogPost,
  indexItem,
  indexUser,
  reindexAllBlogPosts,
  reindexAllItems,
  reindexAllUsers,
} from "#lib/server/search/indexer.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const database = temporaryDatabase();
const { db } = database;

type PostStatus = "archived" | "draft" | "published";

const indexed = (type: string) => db.select().from(searchContent).where(eq(searchContent.entityType, type)).all();
const metadataOf = (row: { metadata: string | null } | undefined) => JSON.parse(row?.metadata ?? "null") as unknown;

function addUser(id: string, values: { name?: string; displayName?: string; bio?: string } = {}): void {
  db.insert(user)
    .values({ id, name: id, email: `${id}@example.com`, ...values })
    .run();
}

function addPost(id: string, status: PostStatus, values: { contentBody?: string; excerpt?: string } = {}): void {
  db.insert(blogPost)
    .values({ id, authorId: "author", slug: `slug-${id}`, title: `Title ${id}`, status, ...values })
    .run();
}

function addItem(id: string, status: "active" | "archived", description?: string): void {
  db.insert(item)
    .values({ id, userId: "author", name: `Name ${id}`, status, ...(description ? { description } : {}) })
    .run();
}

beforeEach(() => {
  db.delete(searchContent).run();
  db.delete(blogPost).run();
  db.delete(item).run();
  db.delete(user).run();
  addUser("author", { name: "Author" });
});

afterAll(() => {
  database.remove();
});

function causeOf(query: string): string {
  try {
    db.run(sql.raw(query));
  } catch (error) {
    return String((error as Error).cause);
  }
  return "";
}

describe("indexBlogPost", () => {
  it("indexes a published post", async () => {
    addPost("post-1", "published", { contentBody: "Full article content here", excerpt: "A short summary" });

    await indexBlogPost(db, "post-1");

    const [row] = indexed("blog_post");
    expect(row).toMatchObject({ entityId: "post-1", title: "Title post-1" });
    expect(row?.content).toContain("A short summary");
    expect(row?.content).toContain("Full article content here");
    expect(metadataOf(row)).toEqual({ slug: "slug-post-1", status: "published" });
  });

  it("indexes nothing when the post does not exist", async () => {
    await indexBlogPost(db, "nonexistent");

    expect(indexed("blog_post")).toHaveLength(0);
  });

  it.each(["archived", "draft"] as const)("removes a post that became %s", async (status) => {
    addPost("post-2", "published");
    await indexBlogPost(db, "post-2");
    db.update(blogPost).set({ status }).where(eq(blogPost.id, "post-2")).run();

    await indexBlogPost(db, "post-2");

    expect(indexed("blog_post")).toHaveLength(0);
  });

  it("cannot be given a post without a title", () => {
    expect(causeOf("INSERT INTO blog_post (id, author_id, slug) VALUES ('p', 'author', 'no-title')")).toContain(
      "NOT NULL constraint failed: blog_post.title",
    );
  });

  it("truncates the content to 5000 characters", async () => {
    addPost("post-4", "published", { contentBody: "x".repeat(10_000) });

    await indexBlogPost(db, "post-4");

    expect(indexed("blog_post")[0]?.content.length).toBe(5000);
  });
});

describe("indexItem", () => {
  it("indexes an active item", async () => {
    addItem("item-1", "active", "A useful tool");

    await indexItem(db, "item-1");

    expect(indexed("item")[0]).toMatchObject({ entityId: "item-1", title: "Name item-1", content: "A useful tool" });
  });

  it("skips archived items", async () => {
    addItem("item-2", "archived", "Old tool");

    await indexItem(db, "item-2");

    expect(indexed("item")).toHaveLength(0);
  });

  it("indexes a missing description as empty content", async () => {
    addItem("item-3", "active");

    await indexItem(db, "item-3");

    expect(indexed("item")[0]?.content).toBe("");
  });
});

describe("deindexEntity", () => {
  it("removes only the row with that id and type", async () => {
    addItem("same", "active");
    addPost("same", "published");
    await indexItem(db, "same");
    await indexBlogPost(db, "same");

    await deindexEntity(db, "same", "blog_post");

    expect(indexed("blog_post")).toHaveLength(0);
    expect(indexed("item")).toHaveLength(1);
  });
});

describe("reindexing", () => {
  it("indexes the published posts only", async () => {
    addPost("p1", "published");
    addPost("p2", "draft");
    addPost("p3", "archived");

    expect(await reindexAllBlogPosts(db)).toBe(1);
    expect(indexed("blog_post").map((row) => row.entityId)).toEqual(["p1"]);
  });

  it("indexes the active items only", async () => {
    addItem("i1", "active");
    addItem("i2", "archived");

    expect(await reindexAllItems(db)).toBe(1);
    expect(indexed("item").map((row) => row.entityId)).toEqual(["i1"]);
  });

  it("indexes all users", async () => {
    addUser("u2", { name: "Bob" });

    expect(await reindexAllUsers(db)).toBe(2);
    expect(indexed("user")).toHaveLength(2);
  });
});

describe("indexUser", () => {
  it("indexes the display name and bio without the email address", async () => {
    addUser("user-1", { name: "Jane", displayName: "Jane Doe", bio: "Full-stack developer" });

    await indexUser(db, "user-1");

    const [row] = indexed("user");
    expect(row).toMatchObject({ entityId: "user-1", title: "Jane Doe" });
    expect(row?.content).toContain("Jane Doe");
    expect(row?.content).toContain("Full-stack developer");
    expect(row?.content).not.toContain("user-1@example.com");
    expect(metadataOf(row)).toEqual({});
  });

  it("uses the name when there is no display name", async () => {
    addUser("user-2", { name: "Bob Smith" });

    await indexUser(db, "user-2");

    expect(indexed("user")[0]?.title).toBe("Bob Smith");
  });

  it("cannot be given a user without a name", () => {
    expect(causeOf("INSERT INTO user (id, email) VALUES ('u', 'u@example.com')")).toContain(
      "NOT NULL constraint failed: user.name",
    );
  });

  it("indexes nothing when the user does not exist", async () => {
    await indexUser(db, "nonexistent");

    expect(indexed("user")).toHaveLength(0);
  });
});
