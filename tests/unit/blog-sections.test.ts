import { describe, expect, it } from "bun:test";

import * as tables from "#lib/server/db/tables/index.ts";
import { createSectionSchema, updatePostSchema } from "#lib/domains/blog/contract.ts";
import { load as loadAuthor } from "#src/routes/(blog)/blog/author/[slug]/+page.server.ts";
import { load as loadSection } from "#src/routes/(blog)/blog/section/[slug]/+page.server.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

function blog() {
  const db = createTestDb();
  db.insert(tables.user)
    .values([
      { id: "ann", name: "Ann", email: "ann@example.com", profileSlug: "ann-writes" },
      { id: "bob", name: "Bob", email: "bob@example.com" },
    ])
    .run();
  db.insert(tables.blogSection).values({ id: "politics", name: "Politics", slug: "politics" }).run();
  db.insert(tables.blogPost)
    .values([
      { id: "a", authorId: "ann", title: "In", slug: "in", status: "published", sectionId: "politics" },
      { id: "b", authorId: "bob", title: "Out", slug: "out", status: "published" },
    ])
    .run();
  return db;
}

type Page = { posts: { slug: string }[] };

async function visit(load: typeof loadSection | typeof loadAuthor, slug: string) {
  const event = { locals: { deps: { db: blog() } }, params: { slug }, url: new URL("http://localhost/blog") };
  const data = (await load(event as never)) as unknown as Page;
  return data.posts.map((post) => post.slug);
}

describe("blog sections (news/magazine categories)", () => {
  it("keeps section slugs unique and orders sections by sort order", () => {
    const db = blog();
    const duplicate = () => db.insert(tables.blogSection).values({ id: "p2", name: "P", slug: "politics" }).run();
    expect(duplicate).toThrow();
    expect(db.select().from(tables.blogSection).get()?.sortOrder).toBe(0);
  });

  it("migrates author slugs as a unique column", () => {
    const db = blog();
    const duplicate = () =>
      db.insert(tables.user).values({ id: "c", name: "C", email: "c@example.com", profileSlug: "ann-writes" }).run();
    expect(duplicate).toThrow();
  });

  it("lists only the section's posts on its public page", async () => {
    expect(await visit(loadSection, "politics")).toEqual(["in"]);
  });

  it("finds an author by profile slug and falls back to the user id", async () => {
    expect(await visit(loadAuthor, "ann-writes")).toEqual(["in"]);
    expect(await visit(loadAuthor, "bob")).toEqual(["out"]);
  });

  it("createSectionSchema validates name and slug", () => {
    const ok = createSectionSchema.safeParse({ name: "Politics", slug: "politics" });
    expect(ok.success).toBe(true);

    const badSlug = createSectionSchema.safeParse({ name: "Politics", slug: "Not A Slug!" });
    expect(badSlug.success).toBe(false);

    const missingName = createSectionSchema.safeParse({ slug: "politics" });
    expect(missingName.success).toBe(false);
  });

  it("post update schema accepts a nullable sectionId", () => {
    expect(updatePostSchema.safeParse({ sectionId: "abc" }).success).toBe(true);
    expect(updatePostSchema.safeParse({ sectionId: null }).success).toBe(true);
    expect(updatePostSchema.safeParse({ sectionId: "" }).success).toBe(false);
  });
});
