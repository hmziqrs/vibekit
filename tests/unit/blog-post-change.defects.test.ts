import { beforeEach, describe, expect, it } from "bun:test";

import { changePost, changePosts } from "#lib/domains/blog/lifecycle.server.ts";
import { createPost, updatePost } from "#lib/domains/blog/posts.server.ts";
import { listRevisions, restoreRevision } from "#lib/domains/blog/revisions.server.ts";
import { clearBlogCache, serveBlogCached } from "#lib/server/blog-cache.server.ts";
import { publishDue } from "#lib/domains/blog/publish-due.server.ts";
import { user } from "#lib/server/db/tables/index.ts";
import { updatePostSchema } from "#lib/domains/blog/contract.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

let renders = 0;
const render = () => Promise.resolve(new Response(`render ${++renders}`));
const otherPage = async () => (await serveBlogCached(new Request("http://localhost/blog/second"), "en", render)).text();

async function setUp() {
  const db = createTestDb();
  const author = "author";
  db.insert(user).values({ id: author, name: "Ada", email: "ada@example.com" }).run();
  const first = await createPost(db, author, { slug: "first", title: "First", status: "published" });
  await createPost(db, author, { slug: "second", title: "Second", status: "published" });
  return { db, author, id: first.id };
}

type Blog = Awaited<ReturnType<typeof setUp>>;

const changes: [string, (blog: Blog) => Promise<unknown>][] = [
  [
    "a new post is published",
    ({ db, author }) => createPost(db, author, { slug: "third", title: "Third", status: "published" }),
  ],
  [
    "a post is edited",
    ({ db, author, id }) => updatePost(db, author, id, updatePostSchema.parse({ title: "Renamed" })),
  ],
  ["a post is unpublished", ({ db, author, id }) => changePost(db, author, id, "unpublish")],
  ["a post is deleted", ({ db, author, id }) => changePost(db, author, id, "delete")],
  ["posts are archived together", ({ db, author, id }) => changePosts(db, author, [id], "archive")],
  [
    "a revision is restored",
    async ({ db, author, id }) => {
      await updatePost(db, author, id, updatePostSchema.parse({ title: "Renamed" }));
      const [revision] = listRevisions(db, id, 1);
      await otherPage();
      renders = 0;
      await restoreRevision(db, author, id, revision?.id ?? "");
    },
  ],
  [
    "a scheduled post is published",
    async ({ db, author }) => {
      const scheduledAt = new Date(Date.now() - 1000).toISOString();
      await createPost(db, author, { slug: "due", title: "Due", status: "scheduled", scheduledAt });
      await publishDue(db);
    },
  ],
];

beforeEach(() => {
  renders = 0;
  clearBlogCache();
});

describe("the cached page of another post", () => {
  it.each(changes)("is rendered again when %s", async (_case, change) => {
    const blog = await setUp();
    await otherPage();

    await change(blog);
    const before = renders;
    await otherPage();

    expect(renders).toBe(before + 1);
  });
});
