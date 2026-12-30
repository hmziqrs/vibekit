import { expect, it } from "bun:test";
import { eq, sql } from "drizzle-orm";

import { createPost, updatePost } from "#lib/domains/blog/posts.server.ts";
import { renderPost } from "#lib/markdown.ts";
import { blogPost, user } from "#lib/server/db/tables/index.ts";
import { updatePostSchema } from "#lib/domains/blog/contract.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const documentOf = (text: string): string =>
  JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

it("shows and finds the words of a post written in the editor", async () => {
  const db = createTestDb();
  db.insert(user).values({ id: "author", name: "Ada", email: "ada@example.com" }).run();
  const body = documentOf('Tom & "Jerry" <3');
  const { id } = await createPost(db, "author", { slug: "a", title: "A", status: "published", contentBody: body });
  const saved = () => db.select().from(blogPost).where(eq(blogPost.id, id)).get()?.contentBody ?? "";

  expect(saved()).toBe(body);
  expect(renderPost(saved())).toBe('<p>Tom &amp; "Jerry" &lt;3</p>');
  const indexed = db.get<[content: string]>(sql`SELECT content FROM search_index WHERE search_index MATCH 'jerry'`);
  expect(indexed[0].trim()).toBe('Tom & "Jerry" <3');

  await updatePost(db, "author", id, updatePostSchema.parse({ contentBody: documentOf("later & on") }));
  expect(renderPost(saved())).toBe("<p>later &amp; on</p>");
});
