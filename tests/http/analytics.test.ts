import { createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { blogPost, blogPostView } from "#lib/server/db/tables/index.ts";

const admin = sessionCookie(createUser({ role: "admin", twoFactorEnabled: true }));
const authorId = createUser();

function post(status: "draft" | "published") {
  const id = Bun.randomUUIDv7();
  deps.db.insert(blogPost).values({ id, authorId, title: status, slug: id, status }).run();
  return id;
}

function beacon(path: string, body: unknown, contentType = "application/json") {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return send(path, {
    method: "POST",
    body: text,
    headers: { origin: ORIGIN, "content-type": contentType, "content-length": String(Buffer.byteLength(text)) },
  });
}

describe("analytics", () => {
  it("counts a view once an hour and follows the reading", async () => {
    const postId = post("published");
    const first = await beacon("/api/analytics/view", { postId, referrer: "https://news.example/x" });
    expect(first.status).toBe(201);
    expect(await first.json()).toMatchObject({ recorded: true });
    const second = await beacon("/api/analytics/view", { postId });
    expect(await second.json()).toEqual({ reason: "dedup", recorded: false });
    expect(deps.db.select().from(blogPost).where(eq(blogPost.id, postId)).get()?.viewCount).toBe(1);

    const reading = JSON.stringify({ postId, progress: 90, readTime: 45 });
    const updated = await beacon("/api/analytics/reading", reading, "text/plain;charset=UTF-8");
    expect(await updated.json()).toEqual({ updated: true });
    const view = deps.db.select().from(blogPostView).where(eq(blogPostView.postId, postId)).get();
    expect(view).toMatchObject({ isCompleted: true, readingProgress: 90, referrerDomain: "news.example" });

    const headers = { cookie: admin };
    const overview = await (await send("/api/admin/analytics/overview?days=7", { headers })).json();
    expect(overview).toMatchObject({
      avgCompletion: 100,
      totalViews: 1,
      uniqueVisitors: 1,
      referrers: [{ count: 1, domain: "news.example" }],
      topPosts: [{ slug: postId, views: 1 }],
    });
    const detail = await (await send(`/api/admin/analytics/posts/${postId}`, { headers })).json();
    expect(detail).toMatchObject({ avgReadTime: 45, completionRate: 100, totalViews: 1, dailyViews: [{ count: 1 }] });
  });

  it("refuses drafts, unknown views and bad input", async () => {
    expect((await beacon("/api/analytics/view", { postId: post("draft") })).status).toBe(404);
    expect((await beacon("/api/analytics/view", {})).status).toBe(400);
    expect((await beacon("/api/analytics/reading", "not json", "text/plain")).status).toBe(400);
    const unseen = { postId: post("published"), progress: 1, readTime: 1 };
    expect((await beacon("/api/analytics/reading", unseen)).status).toBe(404);
  });

  it("keeps admin analytics from users", async () => {
    const headers = { cookie: sessionCookie(createUser()) };
    expect((await send("/api/admin/analytics/overview", { headers })).status).toBe(403);
  });
});
