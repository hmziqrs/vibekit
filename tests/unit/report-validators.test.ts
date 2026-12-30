import { createReportSchema } from "#lib/domains/moderation/contract.ts";
import { describe, expect, it } from "bun:test";

describe("create report schema", () => {
  it("validates a complete report", () => {
    const result = createReportSchema.safeParse({
      entityId: "abc-123",
      entityType: "item",
      reason: "spam",
    });
    expect(result.success).toBe(true);
  });

  it("validates with optional description", () => {
    const result = createReportSchema.safeParse({
      description: "This is spam content",
      entityId: "abc-123",
      entityType: "blogPost",
      reason: "inappropriate",
    });
    expect(result.success).toBe(true);
  });

  it("rejects missing entityId", () => {
    const result = createReportSchema.safeParse({
      entityType: "item",
      reason: "spam",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid entityType", () => {
    const result = createReportSchema.safeParse({
      entityId: "abc-123",
      entityType: "invalidType",
      reason: "spam",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid reason", () => {
    const result = createReportSchema.safeParse({
      entityId: "abc-123",
      entityType: "item",
      reason: "invalid_reason",
    });
    expect(result.success).toBe(false);
  });

  it("rejects description over 1000 chars", () => {
    const result = createReportSchema.safeParse({
      description: "x".repeat(1001),
      entityId: "abc-123",
      entityType: "item",
      reason: "spam",
    });
    expect(result.success).toBe(false);
  });

  it("accepts all valid entity types", () => {
    const types = ["blogPost", "contactSubmission", "item", "organization", "team", "user"];
    for (const type of types) {
      const result = createReportSchema.safeParse({
        entityId: "abc-123",
        entityType: type,
        reason: "spam",
      });
      expect(result.success).toBe(true);
    }
  });

  it("accepts all valid reasons", () => {
    const reasons = ["harassment", "inappropriate", "misinformation", "other", "spam"];
    for (const reason of reasons) {
      const result = createReportSchema.safeParse({
        entityId: "abc-123",
        entityType: "item",
        reason,
      });
      expect(result.success).toBe(true);
    }
  });

  it("trims description whitespace", () => {
    const result = createReportSchema.parse({
      description: "  spaced content  ",
      entityId: "abc-123",
      entityType: "item",
      reason: "spam",
    });
    expect(result.description).toBe("spaced content");
  });
});
