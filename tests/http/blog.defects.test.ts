import { deps } from "#root/tests/http/gateway-harness.ts";
import { admin, call, createPost } from "#root/tests/http/blog-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { sanitizeEmbedHtml } from "#lib/domains/blog/link-preview.server.ts";
import { tagSlug } from "#lib/domains/blog/taxonomy.server.ts";
import { publishDue } from "#lib/domains/blog/publish-due.server.ts";
import {
  auditLog,
  blogPost,
  blogPostRevision,
  blogPostSlugHistory,
  searchContent,
} from "#lib/server/db/tables/index.ts";

const rowOf = (id: string) => deps.db.select().from(blogPost).where(eq(blogPost.id, id)).get();
const auditsOf = (id: string) =>
  deps.db
    .select()
    .from(auditLog)
    .where(eq(auditLog.entityId, id))
    .all()
    .map((row) => row.action);
const indexed = (id: string) => deps.db.select().from(searchContent).where(eq(searchContent.entityId, id)).all().length;
const historyOf = (id: string) =>
  deps.db.select().from(blogPostSlugHistory).where(eq(blogPostSlugHistory.postId, id)).all();

describe("blog defects", () => {
  it("lets an admin bulk-delete right after creating a page of posts", async () => {
    const who = admin();
    const ids: string[] = [];
    for (let post = 0; post < 21; post++) ids.push((await createPost(who)).id);
    const removed = await call(who, "POST", "/api/blog/bulk-delete", { ids });
    expect(removed.status).toBe(200);
  });

  it("b:B11 answers 409 for a taken slug and writes no history row", async () => {
    const who = admin();
    const first = await createPost(who);
    const second = await createPost(who);
    const response = await call(who, "PATCH", `/api/blog/${second.id}`, { slug: first.slug });
    expect(response.status).toBe(409);
    expect(historyOf(second.id)).toEqual([]);
  });

  it("b:B12 stores every accepted create field and refuses a schedule without a date", async () => {
    const who = admin();
    const scheduledAt = "2031-01-01T00:00:00.000Z";
    const { id } = await createPost(who, {
      canonicalUrl: "https://example.com/a",
      ogImageUrl: "/cdn/blog/og.png",
      status: "scheduled",
      scheduledAt,
    });
    expect(rowOf(id)).toMatchObject({ canonicalUrl: "https://example.com/a", ogImageUrl: "/cdn/blog/og.png" });
    expect(rowOf(id)?.scheduledAt?.toISOString()).toBe(scheduledAt);
    const bad = await call(who, "POST", "/api/blog", { title: "x", slug: "no-date", status: "scheduled" });
    expect(bad.status).toBe(400);
    const draft = await createPost(who);
    expect((await call(who, "PATCH", `/api/blog/${draft.id}`, { status: "scheduled" })).status).toBe(400);
  });

  it("b:B38 records a cleared excerpt and body in the revision", async () => {
    const who = admin();
    const { id } = await createPost(who, { excerpt: "old", contentBody: "old body" });
    await call(who, "PATCH", `/api/blog/${id}`, { excerpt: null, contentBody: null });
    const [revision] = deps.db.select().from(blogPostRevision).where(eq(blogPostRevision.postId, id)).all();
    expect(revision).toMatchObject({ excerpt: null, contentBody: null });
  });

  it("b:B36 gives non-Latin tag names their own slugs", async () => {
    const who = admin();
    const statuses = [];
    for (const name of ["خبریں", "کھیل"]) {
      statuses.push((await call(who, "POST", "/api/blog/tags", { name })).status);
    }
    expect(statuses).toEqual([201, 201]);
    expect(tagSlug("خبریں")).toBe("خبریں");
    expect(tagSlug("!!!")).not.toBe(tagSlug("???"));
  });

  it("b:B39 hides trashed posts from reads, edits and publishing", async () => {
    const who = admin();
    const { id } = await createPost(who);
    await call(who, "DELETE", `/api/blog/${id}`);
    expect((await call(who, "GET", `/api/blog/${id}`)).status).toBe(404);
    expect((await call(who, "PATCH", `/api/blog/${id}`, { title: "y" })).status).toBe(404);
    expect((await call(who, "POST", `/api/blog/${id}/publish`)).status).toBe(404);
  });

  it("b:B39 keeps the first publish date when a post is published again", async () => {
    const who = admin();
    const { id } = await createPost(who, { status: "published" });
    const first = new Date("2020-01-01T00:00:00.000Z");
    deps.db.update(blogPost).set({ publishedAt: first }).where(eq(blogPost.id, id)).run();
    await call(who, "POST", `/api/blog/${id}/unpublish`);
    await call(who, "POST", `/api/blog/${id}/publish`);
    expect(rowOf(id)?.publishedAt).toEqual(first);
  });

  it("b:B45 sanitises embed HTML with a parser", () => {
    const clean = sanitizeEmbedHtml(
      '<iframe src="https://v.example/e" srcdoc="<script>alert(1)</script>" width="560"></iframe>' +
        '<img src=x onerror=alert(1)><a href="javascript&#58;alert(1)">a</a><iframe src="data:text/html,x"></iframe>',
    );
    expect(clean).toContain('src="https://v.example/e"');
    expect(clean).toContain('width="560"');
    expect(clean).not.toMatch(/srcdoc|onerror|<img|javascript|data:text/);
  });

  it("b:B15 never connects the link preview to a private address", async () => {
    let hits = 0;
    const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response(String(++hits)) });
    const url = `http://[::ffff:127.0.0.1]:${server.port}/`;
    const response = await call(admin(), "POST", "/api/blog/link-preview", { url });
    await server.stop(true);
    expect(response.status).toBe(400);
    expect(hits).toBe(0);
  });

  it("b:B25 answers 404 for unknown ids and writes no audit row", async () => {
    const who = admin();
    for (const path of ["bulk-delete", "bulk-archive"]) {
      expect((await call(who, "POST", `/api/blog/${path}`, { ids: ["missing-post"] })).status).toBe(404);
    }
    expect(auditsOf("missing-post")).toEqual([]);
  });

  it("b:B26 audits, deindexes and counts only the posts a bulk action changed", async () => {
    const who = admin();
    const one = await createPost(who, { status: "published" });
    const two = await createPost(who, { status: "published" });
    const archived = await call(who, "POST", "/api/blog/bulk-archive", { ids: [one.id, "missing-post"] });
    expect(await archived.json()).toEqual({ archived: 1, success: true });
    const removed = await call(who, "POST", "/api/blog/bulk-delete", { ids: [two.id] });
    expect(await removed.json()).toEqual({ deleted: 1, success: true });
    expect(auditsOf(one.id)).toContain("blog.archive");
    expect(auditsOf(two.id)).toContain("blog.delete");
    expect([indexed(one.id), indexed(two.id)]).toEqual([0, 0]);
  });

  it("publishes each due post once and leaves trashed or later ones", async () => {
    const who = admin();
    const due = await createPost(who, { status: "scheduled", scheduledAt: "2020-01-01T00:00:00.000Z" });
    const later = await createPost(who, { status: "scheduled", scheduledAt: "2099-01-01T00:00:00.000Z" });
    const trashed = await createPost(who, { status: "scheduled", scheduledAt: "2020-01-01T00:00:00.000Z" });
    await call(who, "DELETE", `/api/blog/${trashed.id}`);
    const [first, second] = await Promise.all([publishDue(deps.db), publishDue(deps.db)]);
    expect([first.published, second.published]).toEqual([1, 0]);
    expect(rowOf(due.id)?.status).toBe("published");
    expect([rowOf(later.id)?.status, rowOf(trashed.id)?.status]).toEqual(["scheduled", "scheduled"]);
    expect(auditsOf(due.id).filter((action) => action === "blog.publish")).toHaveLength(1);
  });
});
