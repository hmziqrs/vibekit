import { afterAll, beforeEach, describe, expect, it } from "bun:test";

import { blogPost, comment, user } from "#lib/server/db/tables/index.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const database = temporaryDatabase();
const { db } = database;

db.insert(user).values({ id: "user-1", name: "Ada", email: "ada@example.com" }).run();
db.insert(blogPost).values({ id: "post-1", authorId: "user-1", slug: "post", title: "Post", contentBody: "" }).run();

function addComment(content: string): void {
  db.insert(comment).values({ authorId: "user-1", postId: "post-1", content }).run();
}

afterAll(() => {
  database.remove();
});

describe("spam-detector deep", () => {
  beforeEach(() => {
    db.delete(comment).run();
  });

  describe("detectSpam", () => {
    it("returns clean result for normal content", async () => {
      const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
      const result = await detectSpam({
        content: "This is a perfectly normal comment about the article.",
        db,
        ipAddress: "1.2.3.4",
        userId: "user-1",
      });
      expect(result.isSpam).toBe(false);
      expect(result.score).toBeLessThan(50);
      expect(result.reasons).toEqual([]);
    });

    it("detects blocked keywords", async () => {
      const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
      const result = await detectSpam({
        content: "Buy viagra now for free money!",
        db,
        ipAddress: "1.2.3.4",
        userId: "user-1",
      });
      expect(result.score).toBeGreaterThanOrEqual(30);
      expect(result.reasons.some((reason) => reason.includes("blocked_keyword:"))).toBe(true);
    });

    it("detects excessive links", async () => {
      const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
      const result = await detectSpam({
        content: "Check out http://a.com http://b.com http://c.com http://d.com",
        db,
        ipAddress: "1.2.3.4",
        userId: "user-1",
      });
      expect(result.reasons).toContain("excessive_links");
      expect(result.score).toBeGreaterThanOrEqual(20);
    });

    it("detects repeated characters", async () => {
      const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
      const result = await detectSpam({
        content: "Hello!!!!!!!!! That is amazing",
        db,
        ipAddress: "1.2.3.4",
        userId: "user-1",
      });
      expect(result.reasons).toContain("repeated_characters");
    });

    it("detects excessive caps", async () => {
      const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
      const result = await detectSpam({
        content: "THIS IS ALL CAPS AND VERY LOUD AND ANNOYING TEXT",
        db,
        ipAddress: "1.2.3.4",
        userId: "user-1",
      });
      expect(result.reasons).toContain("excessive_caps");
    });

    it("does not flag short content as excessive caps", async () => {
      const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
      const result = await detectSpam({
        content: "OK",
        db,
        ipAddress: "1.2.3.4",
        userId: "user-1",
      });
      expect(result.reasons).not.toContain("excessive_caps");
    });

    it("flags very short content", async () => {
      const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
      const result = await detectSpam({
        content: "ok",
        db,
        ipAddress: "1.2.3.4",
        userId: "user-1",
      });
      expect(result.reasons).toContain("too_short");
      expect(result.score).toBeGreaterThanOrEqual(10);
    });

    it("detects duplicate content from same user", async () => {
      const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
      addComment("Same comment again");
      const result = await detectSpam({
        content: "Same comment again",
        db,
        ipAddress: "1.2.3.4",
        userId: "user-1",
      });
      expect(result.reasons).toContain("duplicate_content");
      expect(result.score).toBeGreaterThanOrEqual(25);
    });

    it("flags as spam when score exceeds threshold", async () => {
      const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
      const content = "FREE MONEY click here now!!!!!!! http://a.com http://b.com http://c.com http://d.com";
      addComment(content);
      const result = await detectSpam({
        content,
        db,
        ipAddress: "1.2.3.4",
        userId: "user-1",
      });
      expect(result.isSpam).toBe(true);
      expect(result.score).toBeGreaterThanOrEqual(50);
    });

    it("is case-insensitive for keywords", async () => {
      const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
      const result = await detectSpam({
        content: "VIAGRA IS THE BEST",
        db,
        ipAddress: "1.2.3.4",
        userId: "user-1",
      });
      expect(result.reasons.some((reason) => reason.includes("blocked_keyword:"))).toBe(true);
    });

    it("does not double-count same keyword category", async () => {
      const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
      const result = await detectSpam({
        content: "viagra viagra viagra",
        db,
        ipAddress: "1.2.3.4",
        userId: "user-1",
      });
      const keywordReasons = result.reasons.filter((r: string) => r.startsWith("blocked_keyword:"));
      expect(keywordReasons).toHaveLength(1);
    });

    it("allows content with fewer than 4 links", async () => {
      const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
      const result = await detectSpam({
        content: "Check http://a.com and http://b.com and http://c.com",
        db,
        ipAddress: "1.2.3.4",
        userId: "user-1",
      });
      expect(result.reasons).not.toContain("excessive_links");
    });

    it("does not flag normal punctuation as repeated characters", async () => {
      const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
      const result = await detectSpam({
        content: "That is great!!! I agree!!",
        db,
        ipAddress: "1.2.3.4",
        userId: "user-1",
      });
      expect(result.reasons).not.toContain("repeated_characters");
    });
  });
});
