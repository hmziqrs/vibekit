import { eq } from "drizzle-orm";

import { recordReading, recordView } from "#lib/domains/analytics/service.server.ts";
import { blogPost, blogPostView, user } from "#lib/server/db/tables/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";
import { recordReadingSchema, recordViewSchema } from "#lib/domains/analytics/contract.ts";
import { describe, expect, it } from "bun:test";

describe("recordViewSchema", () => {
  it("validates postId only", () => {
    const result = recordViewSchema.safeParse({ postId: "abc-123" });
    expect(result.success).toBeTruthy();
  });

  it("validates postId with referrer", () => {
    const result = recordViewSchema.safeParse({
      postId: "abc-123",
      referrer: "https://google.com/search",
    });
    expect(result.success).toBeTruthy();
  });

  it("rejects missing postId", () => {
    const result = recordViewSchema.safeParse({});
    expect(result.success).toBeFalsy();
  });

  it("rejects empty postId", () => {
    const result = recordViewSchema.safeParse({ postId: "" });
    expect(result.success).toBeFalsy();
  });

  it("trims referrer whitespace", () => {
    const data = recordViewSchema.parse({ postId: "abc-123", referrer: "  https://google.com  " });
    expect(data.referrer).toBe("https://google.com");
  });

  it("rejects referrer exceeding 500 chars", () => {
    const result = recordViewSchema.safeParse({ postId: "abc-123", referrer: "x".repeat(501) });
    expect(result.success).toBeFalsy();
  });

  it("referrer is optional", () => {
    const data = recordViewSchema.parse({ postId: "abc-123" });
    expect(data.referrer).toBeUndefined();
  });
});

describe("recordReadingSchema", () => {
  it("validates progress and readTime", () => {
    const result = recordReadingSchema.safeParse({
      postId: "abc-123",
      progress: 50,
      readTime: 120,
    });
    expect(result.success).toBeTruthy();
  });

  it("rejects missing postId", () => {
    const result = recordReadingSchema.safeParse({ progress: 50, readTime: 120 });
    expect(result.success).toBeFalsy();
  });

  it("rejects missing progress", () => {
    const result = recordReadingSchema.safeParse({ postId: "abc-123", readTime: 120 });
    expect(result.success).toBeFalsy();
  });

  it("rejects missing readTime", () => {
    const result = recordReadingSchema.safeParse({ postId: "abc-123", progress: 50 });
    expect(result.success).toBeFalsy();
  });

  it("rejects progress below 0", () => {
    const result = recordReadingSchema.safeParse({
      postId: "abc-123",
      progress: -1,
      readTime: 120,
    });
    expect(result.success).toBeFalsy();
  });

  it("rejects progress above 100", () => {
    const result = recordReadingSchema.safeParse({
      postId: "abc-123",
      progress: 101,
      readTime: 120,
    });
    expect(result.success).toBeFalsy();
  });

  it("rejects readTime below 0", () => {
    const result = recordReadingSchema.safeParse({
      postId: "abc-123",
      progress: 50,
      readTime: -1,
    });
    expect(result.success).toBeFalsy();
  });

  it("accepts progress of 0", () => {
    const result = recordReadingSchema.safeParse({
      postId: "abc-123",
      progress: 0,
      readTime: 0,
    });
    expect(result.success).toBeTruthy();
  });

  it("accepts progress of 100", () => {
    const result = recordReadingSchema.safeParse({
      postId: "abc-123",
      progress: 100,
      readTime: 600,
    });
    expect(result.success).toBeTruthy();
  });

  it("rejects non-integer progress", () => {
    const result = recordReadingSchema.safeParse({
      postId: "abc-123",
      progress: 50.5,
      readTime: 120,
    });
    expect(result.success).toBeFalsy();
  });

  it("rejects non-integer readTime", () => {
    const result = recordReadingSchema.safeParse({
      postId: "abc-123",
      progress: 50,
      readTime: 120.5,
    });
    expect(result.success).toBeFalsy();
  });
});

const db = createTestDb();
db.insert(user).values({ id: "author", name: "A", email: "a@example.test" }).run();
db.insert(blogPost)
  .values({ id: "post", authorId: "author", title: "P", slug: "p", contentBody: "x", status: "published" })
  .run();
const viewOf = (visitorHash: string) =>
  db.select().from(blogPostView).where(eq(blogPostView.visitorHash, visitorHash)).get();

describe("reading completion logic", () => {
  function completed(progress: number, readTime: number): boolean | undefined {
    const visitorHash = Bun.randomUUIDv7();
    recordView(db, { postId: "post", referrer: undefined, userAgent: "test", visitorHash });
    recordReading(db, { postId: "post", progress, readTime, visitorHash });
    return viewOf(visitorHash)?.isCompleted;
  }

  it("marks as completed when progress >= 80 and readTime >= 30", () => {
    expect(completed(85, 30)).toBe(true);
  });

  it("does not mark as completed when progress < 80", () => {
    expect(completed(75, 60)).toBe(false);
  });

  it("does not mark as completed when readTime < 30", () => {
    expect(completed(90, 20)).toBe(false);
  });

  it("boundary: progress exactly 80", () => {
    expect(completed(80, 31)).toBe(true);
  });

  it("boundary: readTime exactly 30", () => {
    expect(completed(81, 30)).toBe(true);
  });
});

describe("referrer domain extraction", () => {
  function domainOf(referrer: string): string | null | undefined {
    const visitorHash = Bun.randomUUIDv7();
    recordView(db, { postId: "post", referrer, userAgent: "test", visitorHash });
    return viewOf(visitorHash)?.referrerDomain;
  }

  it("extracts domain from valid URL", () => {
    expect(domainOf("https://www.google.com/search?q=test")).toBe("www.google.com");
  });

  it("extracts domain from simple URL", () => {
    expect(domainOf("https://twitter.com")).toBe("twitter.com");
  });

  it("handles invalid referrer gracefully", () => {
    expect(domainOf("not-a-url")).toBeNull();
  });
});
