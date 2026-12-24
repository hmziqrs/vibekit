import { createUser, deps, errorOf, ORIGIN, postJson, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { auditLog, blogPost, comment, job } from "#lib/server/db/tables/index.ts";

function createPost(status: "draft" | "published" = "published") {
  const id = Bun.randomUUIDv7();
  const authorId = createUser();
  deps.db
    .insert(blogPost)
    .values({ id, authorId, slug: `slug-${id}`, title: "A post", status })
    .run();
  return { id, authorId };
}

const rowOf = (id: string) => deps.db.select().from(comment).where(eq(comment.id, id)).get();
const headersFor = (userId: string) => ({ cookie: sessionCookie(userId), origin: ORIGIN });
const admin = () => createUser({ role: "admin", twoFactorEnabled: true });

async function write(userId: string, postId: string, content: string, peer = "203.0.113.20") {
  const response = await postJson(`/api/comments/${postId}`, { content }, headersFor(userId), { peer });
  expect(response.status).toBe(201);
  return (await response.json()) as { id: string; status: string };
}

function patch(path: string, userId: string, body: unknown) {
  const text = JSON.stringify(body);
  return send(path, {
    method: "PATCH",
    body: text,
    headers: { "content-type": "application/json", "content-length": String(text.length), ...headersFor(userId) },
  });
}

const listed = async (postId: string) =>
  (await (await send(`/api/comments/${postId}`)).json()) as {
    comments: { id: string; replyCount: number; replies: unknown[] }[];
    page: number;
    total: number;
  };

const approve = (id: string) => patch(`/api/admin/comments/${id}/moderate`, admin(), { status: "approved" });

describe("comments", () => {
  it("lists approved comments with their replies", async () => {
    const post = createPost();
    const writer = admin();
    const top = await write(writer, post.id, "First comment");
    const reply = await postJson(
      `/api/comments/${post.id}`,
      { content: "A reply", parentId: top.id },
      headersFor(writer),
    );
    expect(reply.status).toBe(201);
    const page = await listed(post.id);
    expect(page).toMatchObject({ page: 1, total: 1 });
    expect(page.comments[0]).toMatchObject({ id: top.id, replyCount: 1 });
    expect(page.comments[0]?.replies).toHaveLength(1);
    expect(deps.db.select().from(job).where(eq(job.name, "email.send")).all().length).toBeGreaterThan(0);
  });

  it("A-32 shows no comments of a post that is not published", async () => {
    const post = createPost();
    await write(admin(), post.id, "Visible while published");
    deps.db.update(blogPost).set({ status: "draft" }).where(eq(blogPost.id, post.id)).run();
    expect(await listed(post.id)).toEqual({ comments: [], page: 1, total: 0 });
  });

  it("b:B16 sends an edited approved comment back to moderation and records it", async () => {
    const post = createPost();
    const writer = createUser();
    const { id } = await write(writer, post.id, "A polite comment");
    await approve(id);

    expect(await (await patch(`/api/comments/${id}`, writer, { content: "Another polite one" })).json()).toEqual({
      success: true,
    });
    expect(rowOf(id)?.status).toBe("pending");
    await approve(id);
    await patch(`/api/comments/${id}`, writer, { content: "VIAGRA CASINO free money WINNER AAAAAAA" });
    expect(rowOf(id)?.status).toBe("spam");
    const actions = deps.db.select().from(auditLog).where(eq(auditLog.entityId, id)).all();
    expect(actions.map((entry) => entry.action)).toContain("comment.update");
  });

  it("b:B37 records the caller address and no moderator on a spam comment", async () => {
    const post = createPost();
    const spam = await write(createUser(), post.id, "VIAGRA CASINO free money WINNER AAAAAAA", "203.0.113.77");
    expect(spam.status).toBe("spam");
    expect(rowOf(spam.id)).toMatchObject({ moderatedBy: null, ipAddress: "203.0.113.77" });
  });

  it("lets only the author edit, and the author or an admin delete", async () => {
    const post = createPost();
    const { id } = await write(createUser(), post.id, "Mine");
    expect((await patch(`/api/comments/${id}`, createUser(), { content: "Theirs" })).status).toBe(403);
    const other = await send(`/api/comments/${id}`, { method: "DELETE", headers: headersFor(createUser()) });
    expect(other.status).toBe(403);
    const removed = await send(`/api/comments/${id}`, { method: "DELETE", headers: headersFor(admin()) });
    expect(await removed.json()).toEqual({ success: true });
    expect(rowOf(id)).toBeUndefined();
  });

  it("refuses anonymous writes and unpublished posts", async () => {
    const draft = createPost("draft");
    expect((await postJson(`/api/comments/${draft.id}`, { content: "x" })).status).toBe(401);
    const response = await postJson(`/api/comments/${draft.id}`, { content: "hello" }, headersFor(createUser()));
    expect(response.status).toBe(404);
    expect((await errorOf(response)).message).toBe("Post not found");
  });

  it("serves the admin list, stats and delete to admins only", async () => {
    const post = createPost();
    const { id } = await write(createUser(), post.id, "Waiting for review");
    const cookie = sessionCookie(admin());
    expect((await send("/api/admin/comments", { headers: { cookie: sessionCookie(createUser()) } })).status).toBe(403);
    const list = await send("/api/admin/comments?status=pending&sortBy=authorName", { headers: { cookie } });
    expect(((await list.json()) as { comments: { id: string }[] }).comments.map((entry) => entry.id)).toContain(id);
    const stats = await send("/api/admin/comments/stats", { headers: { cookie } });
    expect(Object.keys((await stats.json()) as object).sort()).toEqual(["approved", "pending", "rejected", "spam"]);
    const removed = await send(`/api/admin/comments/${id}`, { method: "DELETE", headers: { cookie, origin: ORIGIN } });
    expect(await removed.json()).toEqual({ success: true });
  });
});
