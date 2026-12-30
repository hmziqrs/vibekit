import { afterAll, beforeEach, describe, expect, it } from "bun:test";

import { blogPost, comment, user } from "#lib/server/db/tables/index.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const database = temporaryDatabase();
const { db } = database;

db.insert(user).values({ id: "user-1", name: "Ada", email: "ada@example.com" }).run();
db.insert(blogPost).values({ id: "post-1", authorId: "user-1", slug: "post", title: "Post", contentBody: "" }).run();

function addComments(contents: string[]): void {
  for (const content of contents) {
    db.insert(comment).values({ authorId: "user-1", postId: "post-1", content }).run();
  }
}

function addEarlierComments(count: number): void {
  addComments(Array.from({ length: count }, (_, index) => `earlier ${index}`));
}

beforeEach(() => {
  db.delete(comment).run();
});

afterAll(() => {
  database.remove();
});

describe("spam-detector module", () => {
  it("exports detectSpam function", async () => {
    const mod = await import("#lib/domains/comments/spam-detector.server.ts");
    expect(typeof mod.detectSpam).toBe("function");
  });
});

describe("blocked keywords", () => {
  it.each([
    ["viagra", "blocked_keyword:viagra"],
    ["casino", "blocked_keyword:casino"],
    ["free money", "blocked_keyword:free money"],
    ["crypto giveaway", "blocked_keyword:crypto giveaway"],
    ["double your bitcoin", "blocked_keyword:double your bitcoin"],
  ])('detects "%s" as blocked keyword', async (keyword, reason) => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    const result = await detectSpam({
      content: `Hey check this out: ${keyword}!!!`,
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.reasons).toContain(reason);
    expect(result.score).toBeGreaterThanOrEqual(30);
  });

  it("does not flag clean content", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    const result = await detectSpam({
      content: "This is a perfectly normal comment about the article.",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.isSpam).toBe(false);
    expect(result.score).toBe(0);
  });
});

describe("excessive links", () => {
  it("flags content with more than 3 links", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    const result = await detectSpam({
      content: "Check out http://a.com http://b.com http://c.com http://d.com",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.reasons).toContain("excessive_links");
  });

  it("does not flag content with 3 or fewer links", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    const result = await detectSpam({
      content: "Check out http://a.com http://b.com http://c.com",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.reasons).not.toContain("excessive_links");
  });
});

describe("repeated characters", () => {
  it("flags content with 6+ repeated characters", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    const result = await detectSpam({
      content: "Wowwwwwww this is amazing",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.reasons).toContain("repeated_characters");
  });

  it("does not flag content with 5 or fewer repeated characters", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    const result = await detectSpam({
      content: "Wowwwww this is amazing",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.reasons).not.toContain("repeated_characters");
  });
});

describe("excessive caps", () => {
  it("flags content with >70% uppercase letters (10+ letters)", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    const result = await detectSpam({
      content: "THIS IS ABSOLUTELY INCREDIBLE AND AMAZING",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.reasons).toContain("excessive_caps");
  });

  it("does not flag short content even if all caps", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    const result = await detectSpam({
      content: "OK",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.reasons).not.toContain("excessive_caps");
  });

  it("does not flag mixed case content", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    const result = await detectSpam({
      content: "This is a normal comment with some Words capitalized",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.reasons).not.toContain("excessive_caps");
  });
});

describe("too short content", () => {
  it("flags content shorter than 3 characters", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    const result = await detectSpam({
      content: "hi",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.reasons).toContain("too_short");
    expect(result.score).toBeGreaterThanOrEqual(10);
  });

  it("does not flag content 3+ characters", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    const result = await detectSpam({
      content: "hey",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.reasons).not.toContain("too_short");
  });
});

describe("duplicate content", () => {
  it("flags duplicate content from same user within 1 hour", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    addComments(["Same comment again"]);
    const result = await detectSpam({
      content: "Same comment again",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.reasons).toContain("duplicate_content");
  });
});

describe("rate exceeded", () => {
  it("flags when user has >10 comments in last hour", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    addEarlierComments(12);
    const result = await detectSpam({
      content: "Normal content",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.reasons).toContain("rate_exceeded");
  });

  it("does not flag when user has 10 or fewer comments", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    addEarlierComments(10);
    const result = await detectSpam({
      content: "Normal content",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.reasons).not.toContain("rate_exceeded");
  });
});

describe("spam threshold", () => {
  it("isSpam is true when score >= 50", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    const result = await detectSpam({
      content: "Click here now http://a.com http://b.com http://c.com http://d.com",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.score).toBeGreaterThanOrEqual(50);
    expect(result.isSpam).toBe(true);
  });

  it("isSpam is false when score < 50", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    const result = await detectSpam({
      content: "Great article, thanks for sharing!",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.score).toBeLessThan(50);
    expect(result.isSpam).toBe(false);
  });
});

describe("multiple signals compound", () => {
  it("compound score from multiple signals reaches threshold", async () => {
    const { detectSpam } = await import("#lib/domains/comments/spam-detector.server.ts");
    addComments(["FREE MONEY wwwwww"]);
    const result = await detectSpam({
      content: "FREE MONEY wwwwww",
      db,
      ipAddress: "1.2.3.4",
      userId: "user-1",
    });
    expect(result.score).toBeGreaterThanOrEqual(50);
    expect(result.isSpam).toBe(true);
    expect(result.reasons.length).toBeGreaterThanOrEqual(2);
  });
});
