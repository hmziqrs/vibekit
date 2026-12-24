import { describe, expect, it } from "bun:test";

import { listPosts } from "#lib/domains/blog/posts.server.ts";
import * as tables from "#lib/server/db/tables/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const db = createTestDb();
db.insert(tables.user).values({ id: "author", name: "Ann", email: "ann@example.com" }).run();

const fields = { title: "zebra", slug: "giraffe", excerpt: "okapi", contentBody: "full text search of a user's post" };
db.insert(tables.blogPost)
  .values([
    { id: "match", authorId: "author", status: "published", ...fields },
    {
      id: "other",
      authorId: "author",
      status: "published",
      title: "plain",
      slug: "plain",
      excerpt: "-",
      contentBody: "-",
    },
  ])
  .run();

async function found(q: string | undefined) {
  const list = await listPosts(db, { page: 1, sort: "createdAt", status: "all", ...(q === undefined ? {} : { q }) });
  return list.posts.map((post) => post.id).toSorted();
}

const everything = ["match", "other"];

describe("blog post search", () => {
  it("ignores queries shorter than 2 characters", async () => {
    expect(await found("z")).toEqual(everything);
  });

  it("ignores an empty query", async () => {
    expect(await found("")).toEqual(everything);
  });

  it("lists everything without a query", async () => {
    expect(await found(undefined)).toEqual(everything);
  });

  it.each(Object.entries(fields))("searches the %s", async (_field, value) => {
    expect(await found(value)).toEqual(["match"]);
  });

  it("matches a multi-word phrase", async () => {
    expect(await found("full text search")).toEqual(["match"]);
  });

  it("matches quotes literally and does not treat wildcards as patterns", async () => {
    expect(await found("user's post")).toEqual(["match"]);
    expect(await found("%%")).toEqual([]);
  });

  it("searches with exactly 2 characters", async () => {
    expect(await found("ze")).toEqual(["match"]);
  });

  it("finds text at the end of a very large body", async () => {
    db.insert(tables.blogPost)
      .values({
        id: "large",
        authorId: "author",
        title: "large",
        slug: "large",
        contentBody: `${"a ".repeat(50_000)}quokka`,
      })
      .run();
    expect(await found("quokka")).toEqual(["large"]);
  });
});
