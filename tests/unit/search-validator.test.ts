import { indexDocumentSchema, reindexSchema } from "#lib/domains/search/contract.ts";
import { describe, expect, it } from "bun:test";

describe("indexDocumentSchema", () => {
  const validInput = {
    content: "This is the document content.",
    entityId: "entity-abc-123",
    entityType: "blog_post",
    title: "My Blog Post",
  };

  it("validates minimal required input", () => {
    const result = indexDocumentSchema.safeParse(validInput);
    expect(result.success).toBeTruthy();
  });

  it("accepts optional metadata", () => {
    const result = indexDocumentSchema.safeParse({
      ...validInput,
      metadata: { author: "john", tags: ["svelte", "kit"] },
    });
    expect(result.success).toBeTruthy();
  });

  it("accepts empty metadata object", () => {
    const result = indexDocumentSchema.safeParse({
      ...validInput,
      metadata: {},
    });
    expect(result.success).toBeTruthy();
  });

  it("accepts entityId at max length (200)", () => {
    const result = indexDocumentSchema.safeParse({
      ...validInput,
      entityId: "a".repeat(200),
    });
    expect(result.success).toBeTruthy();
  });

  it("accepts entityType at max length (50)", () => {
    const result = indexDocumentSchema.safeParse({
      ...validInput,
      entityType: "a".repeat(50),
    });
    expect(result.success).toBeTruthy();
  });

  it("accepts title at max length (500)", () => {
    const result = indexDocumentSchema.safeParse({
      ...validInput,
      title: "a".repeat(500),
    });
    expect(result.success).toBeTruthy();
  });

  it("accepts content at max length (50 000)", () => {
    const result = indexDocumentSchema.safeParse({
      ...validInput,
      content: "a".repeat(50_000),
    });
    expect(result.success).toBeTruthy();
  });

  it("accepts content with single character (min)", () => {
    const result = indexDocumentSchema.safeParse({
      ...validInput,
      content: "a",
    });
    expect(result.success).toBeTruthy();
  });

  it("trims whitespace from entityId", () => {
    const data = indexDocumentSchema.parse({
      ...validInput,
      entityId: "  entity-abc  ",
    });
    expect(data.entityId).toBe("entity-abc");
  });

  it("trims whitespace from entityType", () => {
    const data = indexDocumentSchema.parse({
      ...validInput,
      entityType: "  blog_post  ",
    });
    expect(data.entityType).toBe("blog_post");
  });

  it("trims whitespace from title", () => {
    const data = indexDocumentSchema.parse({
      ...validInput,
      title: "  My Blog Post  ",
    });
    expect(data.title).toBe("My Blog Post");
  });

  it("accepts metadata with various value types", () => {
    const result = indexDocumentSchema.safeParse({
      ...validInput,
      metadata: {
        number: 42,
        boolean: true,
        nested: { key: "value" },
        array: [1, 2, 3],
      },
    });
    expect(result.success).toBeTruthy();
  });

  it("rejects missing entityId", () => {
    const { entityId, ...rest } = validInput;
    const result = indexDocumentSchema.safeParse(rest);
    expect(result.success).toBeFalsy();
  });

  it("rejects missing entityType", () => {
    const { entityType, ...rest } = validInput;
    const result = indexDocumentSchema.safeParse(rest);
    expect(result.success).toBeFalsy();
  });

  it("rejects missing title", () => {
    const { title, ...rest } = validInput;
    const result = indexDocumentSchema.safeParse(rest);
    expect(result.success).toBeFalsy();
  });

  it("rejects missing content", () => {
    const { content, ...rest } = validInput;
    const result = indexDocumentSchema.safeParse(rest);
    expect(result.success).toBeFalsy();
  });

  it("rejects empty object", () => {
    const result = indexDocumentSchema.safeParse({});
    expect(result.success).toBeFalsy();
  });

  it("rejects entityId that is not a string", () => {
    const result = indexDocumentSchema.safeParse({ ...validInput, entityId: 123 });
    expect(result.success).toBeFalsy();
  });

  it("rejects entityType that is not a string", () => {
    const result = indexDocumentSchema.safeParse({ ...validInput, entityType: true });
    expect(result.success).toBeFalsy();
  });

  it("rejects title that is not a string", () => {
    const result = indexDocumentSchema.safeParse({ ...validInput, title: 42 });
    expect(result.success).toBeFalsy();
  });

  it("rejects content that is not a string", () => {
    const result = indexDocumentSchema.safeParse({ ...validInput, content: null });
    expect(result.success).toBeFalsy();
  });

  it("rejects metadata that is not an object", () => {
    const result = indexDocumentSchema.safeParse({
      ...validInput,
      metadata: "not-an-object",
    });
    expect(result.success).toBeFalsy();
  });

  it("rejects metadata that is an array", () => {
    const result = indexDocumentSchema.safeParse({
      ...validInput,
      metadata: [1, 2, 3],
    });
    expect(result.success).toBeFalsy();
  });

  it("rejects empty entityId", () => {
    const result = indexDocumentSchema.safeParse({ ...validInput, entityId: "" });
    expect(result.success).toBeFalsy();
  });

  it("rejects whitespace-only entityId", () => {
    const result = indexDocumentSchema.safeParse({ ...validInput, entityId: "   " });
    expect(result.success).toBeFalsy();
  });

  it("rejects entityId exceeding max length (201)", () => {
    const result = indexDocumentSchema.safeParse({
      ...validInput,
      entityId: "a".repeat(201),
    });
    expect(result.success).toBeFalsy();
  });

  it("rejects empty entityType", () => {
    const result = indexDocumentSchema.safeParse({ ...validInput, entityType: "" });
    expect(result.success).toBeFalsy();
  });

  it("rejects whitespace-only entityType", () => {
    const result = indexDocumentSchema.safeParse({ ...validInput, entityType: "   " });
    expect(result.success).toBeFalsy();
  });

  it("rejects entityType exceeding max length (51)", () => {
    const result = indexDocumentSchema.safeParse({
      ...validInput,
      entityType: "a".repeat(51),
    });
    expect(result.success).toBeFalsy();
  });

  it("rejects empty title", () => {
    const result = indexDocumentSchema.safeParse({ ...validInput, title: "" });
    expect(result.success).toBeFalsy();
  });

  it("rejects whitespace-only title", () => {
    const result = indexDocumentSchema.safeParse({ ...validInput, title: "   " });
    expect(result.success).toBeFalsy();
  });

  it("rejects title exceeding max length (501)", () => {
    const result = indexDocumentSchema.safeParse({
      ...validInput,
      title: "a".repeat(501),
    });
    expect(result.success).toBeFalsy();
  });

  it("rejects empty content", () => {
    const result = indexDocumentSchema.safeParse({ ...validInput, content: "" });
    expect(result.success).toBeFalsy();
  });

  it("rejects content exceeding max length (50 001)", () => {
    const result = indexDocumentSchema.safeParse({
      ...validInput,
      content: "a".repeat(50_001),
    });
    expect(result.success).toBeFalsy();
  });
});

describe("reindexSchema", () => {
  const validEntityTypes = ["blog_post", "comment", "item", "user"] as const;

  it("accepts an empty object (entityType is optional)", () => {
    const result = reindexSchema.safeParse({});
    expect(result.success).toBeTruthy();
  });

  it("accepts each valid entityType value", () => {
    for (const entityType of validEntityTypes) {
      const result = reindexSchema.safeParse({ entityType });
      expect(result.success).toBeTruthy();
    }
  });

  it("rejects entityType not in the enum", () => {
    const result = reindexSchema.safeParse({ entityType: "organization" });
    expect(result.success).toBeFalsy();
  });

  it("rejects empty entityType string", () => {
    const result = reindexSchema.safeParse({ entityType: "" });
    expect(result.success).toBeFalsy();
  });

  it("rejects entityType that is not a string", () => {
    const result = reindexSchema.safeParse({ entityType: 123 });
    expect(result.success).toBeFalsy();
  });

  it("rejects entityType that is a boolean", () => {
    const result = reindexSchema.safeParse({ entityType: true });
    expect(result.success).toBeFalsy();
  });
});
