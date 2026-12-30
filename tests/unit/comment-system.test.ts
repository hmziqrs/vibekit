import { createUser, deps, ORIGIN, postJson, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

import { blogPost } from "#lib/server/db/tables/index.ts";
import { detectSpam } from "#lib/domains/comments/spam-detector.server.ts";
import { createCommentSchema, moderateCommentSchema, updateCommentSchema } from "#lib/domains/comments/contract.ts";

describe("createCommentSchema", () => {
  it("validates minimal valid input", () => {
    const result = createCommentSchema.safeParse({ content: "Great post!" });
    expect(result.success).toBeTruthy();
  });

  it("validates input with parentId", () => {
    const result = createCommentSchema.safeParse({
      content: "Reply to your comment",
      parentId: "comment-123",
    });
    expect(result.success).toBeTruthy();
  });

  it("rejects empty content", () => {
    const result = createCommentSchema.safeParse({ content: "" });
    expect(result.success).toBeFalsy();
  });

  it("rejects missing content", () => {
    const result = createCommentSchema.safeParse({});
    expect(result.success).toBeFalsy();
  });

  it("rejects content exceeding 5000 chars", () => {
    const result = createCommentSchema.safeParse({ content: "a".repeat(5001) });
    expect(result.success).toBeFalsy();
  });

  it("accepts content at exactly 5000 chars", () => {
    const result = createCommentSchema.safeParse({ content: "a".repeat(5000) });
    expect(result.success).toBeTruthy();
  });

  it("trims whitespace from content", () => {
    const data = createCommentSchema.parse({ content: "  hello  " });
    expect(data.content).toBe("hello");
  });

  it("rejects whitespace-only content after trim", () => {
    const result = createCommentSchema.safeParse({ content: "   " });
    expect(result.success).toBeFalsy();
  });

  it("parentId is optional", () => {
    const data = createCommentSchema.parse({ content: "A comment" });
    expect(data.parentId).toBeUndefined();
  });
});

describe("updateCommentSchema", () => {
  it("validates content update", () => {
    const result = updateCommentSchema.safeParse({ content: "Updated comment" });
    expect(result.success).toBeTruthy();
  });

  it("rejects empty content", () => {
    const result = updateCommentSchema.safeParse({ content: "" });
    expect(result.success).toBeFalsy();
  });

  it("rejects content exceeding 5000 chars", () => {
    const result = updateCommentSchema.safeParse({ content: "b".repeat(5001) });
    expect(result.success).toBeFalsy();
  });

  it("trims whitespace", () => {
    const data = updateCommentSchema.parse({ content: "  updated  " });
    expect(data.content).toBe("updated");
  });
});

describe("moderateCommentSchema", () => {
  it("accepts approved status", () => {
    const result = moderateCommentSchema.safeParse({ status: "approved" });
    expect(result.success).toBeTruthy();
  });

  it("accepts rejected status", () => {
    const result = moderateCommentSchema.safeParse({ status: "rejected" });
    expect(result.success).toBeTruthy();
  });

  it("accepts spam status", () => {
    const result = moderateCommentSchema.safeParse({ status: "spam" });
    expect(result.success).toBeTruthy();
  });

  it("rejects pending status", () => {
    const result = moderateCommentSchema.safeParse({ status: "pending" });
    expect(result.success).toBeFalsy();
  });

  it("rejects invalid status", () => {
    const result = moderateCommentSchema.safeParse({ status: "invalid" });
    expect(result.success).toBeFalsy();
  });

  it("rejects missing status", () => {
    const result = moderateCommentSchema.safeParse({});
    expect(result.success).toBeFalsy();
  });
});

const scan = async (content: string) =>
  (await detectSpam({ content, db: deps.db, ipAddress: "203.0.113.1", userId: "nobody" })).reasons;

describe("spam detection patterns", () => {
  it("detects excessive links", async () => {
    expect(await scan("Check out http://a.com http://b.com http://c.com http://d.com")).toContain("excessive_links");
  });

  it("does not flag normal links", async () => {
    expect(await scan("Check out http://example.com for more info")).toEqual([]);
  });

  it("detects repeated characters", async () => {
    expect(await scan("Hello!!!!!!")).toContain("repeated_characters");
    expect(await scan("Hello!!!")).toEqual([]);
  });

  it("detects excessive caps", async () => {
    expect(await scan("THIS IS COMPLETELY UPPER CASE TEXT")).toContain("excessive_caps");
    expect(await scan("This is normal text")).toEqual([]);
  });

  it("does not flag short text for caps", async () => {
    expect(await scan("OKAY")).toEqual([]);
  });

  it("detects blocked keywords", async () => {
    for (const keyword of ["viagra", "casino", "lottery", "winner", "free money", "crypto giveaway"]) {
      expect(await scan(`Buy ${keyword} now`)).toContain(`blocked_keyword:${keyword}`);
    }
  });

  it("keyword check is case-insensitive", async () => {
    expect(await scan("Buy VIAGRA now")).toContain("blocked_keyword:viagra");
    expect(await scan("Free CASINO chips")).toContain("blocked_keyword:casino");
  });
});

describe("comment status workflow", () => {
  it("accepts each moderation outcome", () => {
    for (const status of ["approved", "rejected", "spam"]) {
      expect(moderateCommentSchema.safeParse({ status }).success).toBeTruthy();
    }
  });

  it("moderation only allows terminal statuses", () => {
    expect(moderateCommentSchema.safeParse({ status: "pending" }).success).toBeFalsy();
  });

  it("nesting is limited to one level", async () => {
    const userId = createUser();
    const postId = Bun.randomUUIDv7();
    deps.db
      .insert(blogPost)
      .values({ id: postId, authorId: userId, title: "P", slug: postId, status: "published" })
      .run();
    const headers = { cookie: sessionCookie(userId), origin: ORIGIN };
    const write = async (content: string, parentId?: string) => {
      const response = await postJson(`/api/comments/${postId}`, { content, parentId }, headers);
      return { status: response.status, body: (await response.json()) as { id: string } };
    };
    const top = await write("Top comment");
    const reply = await write("A reply", top.body.id);
    expect([top.status, reply.status]).toEqual([201, 201]);
    expect((await write("Too deep", reply.body.id)).status).toBe(400);
  });
});
