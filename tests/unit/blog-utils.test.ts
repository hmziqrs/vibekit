import { beforeAll, describe, expect, it } from "bun:test";

import * as tables from "#lib/server/db/tables/index.ts";
import { GET } from "#src/routes/(blog)/blog/feed.xml/+server.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const titles = [
  ["ampersands", "foo & bar", "foo &amp; bar"],
  ["angle brackets", "<script>", "&lt;script&gt;"],
  ["double quotes", 'say "hello"', "say &quot;hello&quot;"],
  ["single quotes", "it's", "it&apos;s"],
  ["already escaped ampersands", "&amp;", "&amp;amp;"],
  ["plain words", "Hello World", "Hello World"],
  [
    "every special character together",
    '<a href="test&foo">it\'s</a>',
    "&lt;a href=&quot;test&amp;foo&quot;&gt;it&apos;s&lt;/a&gt;",
  ],
] as const;

let feed = "";

beforeAll(async () => {
  const db = createTestDb();
  db.insert(tables.user).values({ id: "author", name: "Ann", email: "ann@example.com" }).run();
  db.insert(tables.blogPost)
    .values(
      titles.map(([, title], index) => ({
        id: String(index),
        authorId: "author",
        title,
        slug: `post-${index}`,
        excerpt: index === 0 ? "" : null,
        status: "published" as const,
        publishedAt: new Date(),
      })),
    )
    .run();
  const url = new URL("http://localhost/blog/feed.xml");
  const response = await GET({ locals: { deps: { db } }, request: new Request(url), url } as never);
  feed = await response.text();
});

describe("XML escaping in the blog feed", () => {
  it.each(titles)("escapes %s", (_name, _title, escaped) => {
    expect(feed).toContain(`<title>${escaped}</title>`);
  });

  it("leaves an empty excerpt empty", () => {
    expect(feed).toContain("<description></description>");
  });
});
