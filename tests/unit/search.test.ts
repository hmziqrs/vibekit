import { createSqliteSearchAdapter } from "#lib/server/search/adapter-sqlite.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";
import { indexDocumentSchema, reindexSchema } from "#lib/domains/search/contract.ts";
import { beforeAll, describe, expect, it } from "bun:test";

describe("search Validators", () => {
  describe("indexDocumentSchema", () => {
    it("validates a valid document", () => {
      const result = indexDocumentSchema.safeParse({
        content: "This is the content of the document",
        entityId: "post-123",
        entityType: "blog_post",
        title: "My Blog Post",
      });
      expect(result.success).toBe(true);
    });

    it("validates with metadata", () => {
      const result = indexDocumentSchema.safeParse({
        content: "Content here",
        entityId: "item-1",
        entityType: "item",
        metadata: { author: "John", tags: ["tech"] },
        title: "Test Item",
      });
      expect(result.success).toBe(true);
    });

    it("rejects missing title", () => {
      const result = indexDocumentSchema.safeParse({
        content: "Content",
        entityId: "id-1",
        entityType: "type",
      });
      expect(result.success).toBe(false);
    });

    it("rejects missing content", () => {
      const result = indexDocumentSchema.safeParse({
        entityId: "id-1",
        entityType: "type",
        title: "Title",
      });
      expect(result.success).toBe(false);
    });

    it("rejects content over 50000 chars", () => {
      const result = indexDocumentSchema.safeParse({
        content: "x".repeat(50_001),
        entityId: "id-1",
        entityType: "type",
        title: "Title",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("reindexSchema", () => {
    it("validates empty body", () => {
      const result = reindexSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    it("validates entity type", () => {
      const result = reindexSchema.safeParse({ entityType: "blog_post" });
      expect(result.success).toBe(true);
    });

    it("rejects invalid entity type", () => {
      const result = reindexSchema.safeParse({ entityType: "invalid" });
      expect(result.success).toBe(false);
    });
  });
});

describe("search Query Sanitization", () => {
  const db = createTestDb();
  const adapter = createSqliteSearchAdapter(db);
  const found = async (query: string) => (await adapter.search(query)).hits.map((hit) => hit.entityId);

  beforeAll(async () => {
    await adapter.index({ entityId: "quoted", entityType: "post", title: "test quoted star", content: "hello world" });
  });

  it("removes special FTS characters", async () => {
    expect(await found('test "quoted" *star*')).toEqual(["quoted"]);
  });

  it("handles empty query after sanitization", async () => {
    expect(await found('***"""')).toEqual([]);
  });

  it("preserves normal text", async () => {
    expect(await found("hello world test")).toEqual(["quoted"]);
  });

  it("matches by prefix", async () => {
    expect(await found("tes")).toEqual(["quoted"]);
  });
});
