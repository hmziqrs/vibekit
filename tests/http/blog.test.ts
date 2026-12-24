import { createKey, createUser, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { admin, call, createPost } from "#root/tests/http/blog-client.ts";
import { describe, expect, it } from "bun:test";

async function body<T = Record<string, unknown>>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

describe("blog routes", () => {
  it("refuses anonymous callers, users, admins without a second factor and keys", async () => {
    const plain = createUser();
    const unenrolled = createUser({ role: "admin" });
    const keyed = createKey(createUser({ role: "admin", twoFactorEnabled: true }), ["admin"]);
    expect((await send("/api/blog")).status).toBe(401);
    expect((await call({ cookie: sessionCookie(plain) }, "GET", "/api/blog")).status).toBe(403);
    expect((await call({ cookie: sessionCookie(unenrolled) }, "GET", "/api/blog")).status).toBe(403);
    expect((await send("/api/blog", { headers: { authorization: keyed.authorization } })).status).toBe(403);
  });

  it("walks a post through its lifecycle", async () => {
    const who = admin();
    const created = await call(who, "POST", "/api/blog", { title: "Tide", slug: "tide-tables", contentBody: "one" });
    expect(created.status).toBe(201);
    const { id } = await body<{ id: string }>(created);
    for (const action of ["publish", "unpublish", "archive"]) {
      expect((await call(who, "POST", `/api/blog/${id}/${action}`)).status).toBe(200);
    }
    expect((await call(who, "DELETE", `/api/blog/${id}`)).status).toBe(200);
    const trash = await body<{ posts: { id: string }[]; limit: number }>(
      await call(who, "GET", "/api/blog?status=trash"),
    );
    expect(trash.limit).toBe(20);
    expect(trash.posts.map((post) => post.id)).toContain(id);
    expect((await call(who, "POST", `/api/blog/${id}/restore`)).status).toBe(200);
    const read = await body<{ post: { status: string } }>(await call(who, "GET", `/api/blog/${id}`));
    expect(read.post.status).toBe("archived");
    const content = await body(await call(who, "GET", "/api/blog/tide-tables/content"));
    expect(content).toEqual({ post: { contentBody: "one", id, title: "Tide" } });
    expect((await call(who, "GET", "/api/blog?q=tid&sort=title:asc")).status).toBe(200);
  });

  it("finds published posts in the editor search and lists revisions", async () => {
    const who = admin();
    const { id, slug } = await createPost(who, { title: "Quayside c++", contentBody: "mooring", status: "published" });
    const found = await body<{ results: { id: string; slug: string }[] }>(
      await call(who, "GET", "/api/blog/search?q=quayside%20c%2B%2B"),
    );
    expect(found.results).toMatchObject([{ id, slug }]);
    await call(who, "PATCH", `/api/blog/${id}`, { contentBody: "anchor" });
    const list = await body<{ revisions: { changeDescription: string }[] }>(
      await call(who, "GET", `/api/blog/${id}/revisions`),
    );
    expect(list.revisions.map((revision) => revision.changeDescription)).toEqual(["Draft save"]);
  });

  it("creates, updates and deletes series, sections and tags", async () => {
    const who = admin();
    const cases = [
      { path: "series", key: "series", input: { name: "Voyages", slug: "voyages" } },
      { path: "sections", key: "sections", input: { name: "News", slug: "news" } },
      { path: "tags", key: "tags", input: { name: "Sail Cloth" } },
    ];
    for (const { path, key, input } of cases) {
      const created = await call(who, "POST", `/api/blog/${path}`, input);
      expect(created.status).toBe(201);
      const { id } = await body<{ id: string }>(created);
      expect((await call(who, "POST", `/api/blog/${path}`, input)).status).toBe(409);
      expect((await call(who, "PATCH", `/api/blog/${path}/${id}`, { name: `${input.name} two` })).status).toBe(200);
      const listed = await body<Record<string, { id: string; postCount: number }[]>>(
        await call(who, "GET", `/api/blog/${path}`),
      );
      expect(listed[key]?.find((row) => row.id === id)).toMatchObject({ postCount: 0 });
      expect((await call(who, "DELETE", `/api/blog/${path}/${id}`)).status).toBe(200);
      expect((await call(who, "DELETE", `/api/blog/${path}/${id}`)).status).toBe(404);
    }
  });

  it("answers 400 for an unknown tag and creates nothing", async () => {
    const who = admin();
    const response = await call(who, "POST", "/api/blog", { title: "x", slug: "orphan-tag", tagIds: ["nope"] });
    expect(response.status).toBe(400);
    expect((await call(who, "GET", "/api/blog/orphan-tag/content")).status).toBe(404);
  });
});
