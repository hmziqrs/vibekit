import { publishDue } from "#lib/domains/blog/publish-due.server.ts";
import { blogPost, user } from "#lib/server/db/tables/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";
import { postFieldsSchema, updatePostSchema } from "#lib/domains/blog/contract.ts";
import { describe, expect, it } from "bun:test";

describe("postFieldsSchema", () => {
  it("accepts draft status", () => {
    const result = postFieldsSchema.safeParse({
      slug: "test-post",
      title: "Test Post",
    });
    expect(result.success).toBe(true);
    expect(result.success && result.data.status).toBe("draft");
  });

  it("accepts scheduled status", () => {
    const result = postFieldsSchema.safeParse({
      slug: "test-post",
      status: "scheduled",
      title: "Test Post",
    });
    expect(result.success).toBe(true);
    expect(result.success && result.data.status).toBe("scheduled");
  });

  it("rejects invalid status", () => {
    const result = postFieldsSchema.safeParse({
      slug: "test-post",
      status: "invalid",
      title: "Test Post",
    });
    expect(result.success).toBe(false);
  });
});

describe("updatePostSchema", () => {
  it("accepts scheduled status", () => {
    const result = updatePostSchema.safeParse({
      status: "scheduled",
    });
    expect(result.success).toBe(true);
  });

  it("accepts scheduledAt as ISO datetime string", () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const result = updatePostSchema.safeParse({
      scheduledAt: future,
      status: "scheduled",
    });
    expect(result.success).toBe(true);
    expect(result.success && result.data.scheduledAt).toBeInstanceOf(Date);
  });

  it("accepts null scheduledAt to cancel scheduling", () => {
    const result = updatePostSchema.safeParse({
      scheduledAt: null,
      status: "draft",
    });
    expect(result.success).toBe(true);
    expect(result.success && result.data.scheduledAt).toBeNull();
  });

  it("omits scheduledAt when not provided", () => {
    const result = updatePostSchema.safeParse({
      status: "draft",
    });
    expect(result.success).toBe(true);
    expect(result.success && result.data.scheduledAt).toBeUndefined();
  });

  it("accepts all valid statuses", () => {
    const statuses = ["draft", "published", "archived", "scheduled"] as const;
    for (const status of statuses) {
      const result = updatePostSchema.safeParse({ status });
      expect(result.success).toBe(true);
    }
  });
});

describe("scheduled publishing logic", () => {
  const now = new Date("2026-01-02T00:00:00Z");

  async function statusAfterRun(offsetMs: number | null, values: { status?: "draft"; deletedAt?: Date } = {}) {
    const db = createTestDb();
    db.insert(user).values({ id: "author", name: "A", email: "a@example.test" }).run();
    db.insert(blogPost)
      .values({
        id: "post",
        authorId: "author",
        title: "P",
        slug: "p",
        contentBody: "x",
        status: "scheduled",
        scheduledAt: offsetMs === null ? null : new Date(now.getTime() + offsetMs),
        ...values,
      })
      .run();
    await publishDue(db, now);
    return db.select().from(blogPost).get()?.status;
  }

  it("publishes a scheduled post whose time has passed", async () => {
    expect(await statusAfterRun(-60_000)).toBe("published");
  });

  it("leaves a post scheduled for the future", async () => {
    expect(await statusAfterRun(86_400_000)).toBe("scheduled");
  });

  it("only publishes live scheduled posts that have a date", async () => {
    expect(await statusAfterRun(null)).toBe("scheduled");
    expect(await statusAfterRun(-60_000, { status: "draft" })).toBe("draft");
    expect(await statusAfterRun(-60_000, { deletedAt: now })).toBe("scheduled");
  });
});
