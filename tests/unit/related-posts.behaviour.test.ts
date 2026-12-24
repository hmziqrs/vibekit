import { beforeAll, describe, expect, it } from "bun:test";

import { blogPost, blogPostTag, blogTag, user } from "#lib/server/db/tables/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";
import { load } from "#src/routes/(blog)/blog/[slug]/+page.server.ts";

const db = createTestDb();

interface Related {
  slug: string;
  title: string;
  excerpt: string | null;
  coverImageUrl: string | null;
  publishedAt: Date | null;
}

interface Loaded {
  post: { readingTime: number };
  relatedPosts: Related[];
}

function addPost(slug: string, tags: string[], values: Partial<typeof blogPost.$inferInsert> = {}): void {
  db.insert(blogPost)
    .values({ id: slug, authorId: "author", title: slug, slug, contentBody: "Short.", status: "published", ...values })
    .run();
  for (const tagId of tags) db.insert(blogPostTag).values({ postId: slug, tagId }).run();
}

const open = async (slug: string) =>
  (await load({
    locals: { deps: { db } },
    params: { slug },
    url: new URL(`https://vibekit.link/blog/${slug}`),
  } as never)) as unknown as Loaded;

const relatedSlugs = async (slug: string) => (await open(slug)).relatedPosts.map((post) => post.slug);

beforeAll(() => {
  db.insert(user).values({ id: "author", name: "Author", email: "author@example.test" }).run();
  for (const id of ["dev", "code", "testing", "solo", "many"])
    db.insert(blogTag).values({ id, name: id, slug: id }).run();
  addPost("current", ["dev", "code", "testing"]);
  addPost("two-shared", ["dev", "code"]);
  addPost("one-shared", ["dev"]);
  addPost("three-shared", ["dev", "code", "testing"]);
  addPost("draft", ["dev", "code", "testing"], { status: "draft" });
  addPost("untagged", [], { contentBody: "" });
  addPost("long", [], { contentBody: Array.from({ length: 400 }, () => "word").join(" ") });
  for (let index = 0; index < 6; index++) addPost(`many-${index}`, ["many"]);
  addPost("full", ["solo"], { excerpt: "A summary", coverImageUrl: "/image.jpg", publishedAt: new Date() });
  addPost("reader", ["solo"]);
  addPost("bare", ["solo"]);
});

describe("reading time on a post", () => {
  it("is 1 minute for empty content", async () => {
    expect((await open("untagged")).post.readingTime).toBe(1);
  });

  it("is 1 minute for content under 200 words", async () => {
    expect((await open("current")).post.readingTime).toBe(1);
  });

  it("grows with longer content", async () => {
    expect((await open("long")).post.readingTime).toBe(2);
  });
});

describe("related posts", () => {
  it("ranks published posts by the number of shared tags", async () => {
    expect(await relatedSlugs("current")).toEqual(["three-shared", "two-shared", "one-shared"]);
  });

  it("leaves out the post being read", async () => {
    expect(await relatedSlugs("two-shared")).not.toContain("two-shared");
  });

  it("shows at most three", async () => {
    expect(await relatedSlugs("many-0")).toHaveLength(3);
  });

  it("shows none for a post without tags", async () => {
    expect(await relatedSlugs("untagged")).toEqual([]);
  });

  it("carries the fields a card needs", async () => {
    const full = (await open("reader")).relatedPosts.find((post) => post.slug === "full");

    expect(full).toMatchObject({ title: "full", excerpt: "A summary", coverImageUrl: "/image.jpg" });
    expect(full?.publishedAt).toBeInstanceOf(Date);
  });

  it("allows the optional fields to be empty", async () => {
    const bare = (await open("reader")).relatedPosts.find((post) => post.slug === "bare");

    expect(bare).toMatchObject({ excerpt: null, coverImageUrl: null, publishedAt: null });
  });
});
