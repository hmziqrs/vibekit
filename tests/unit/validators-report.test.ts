import { createReportSchema } from "#lib/domains/moderation/contract.ts";
import { describe, expect, it } from "bun:test";

describe("createReportSchema", () => {
  const validInput = {
    entityId: "post-123",
    entityType: "blogPost",
    reason: "spam",
  };

  it("accepts valid report", () => {
    const result = createReportSchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it("accepts report with description", () => {
    const result = createReportSchema.safeParse({
      ...validInput,
      description: "This is spam content",
    });
    expect(result.success).toBe(true);
  });

  it("trims whitespace from description", () => {
    const data = createReportSchema.parse({ ...validInput, description: "  Spam content  " });
    expect(data.description).toBe("Spam content");
  });

  it("rejects missing entityId", () => {
    const result = createReportSchema.safeParse({ entityType: "blogPost", reason: "spam" });
    expect(result.success).toBe(false);
  });

  it("rejects empty entityId", () => {
    const result = createReportSchema.safeParse({ ...validInput, entityId: "" });
    expect(result.success).toBe(false);
  });

  it("rejects invalid entityType", () => {
    const result = createReportSchema.safeParse({ ...validInput, entityType: "invalid" });
    expect(result.success).toBe(false);
  });

  it("accepts all valid entity types", () => {
    const types = ["blogPost", "comment", "contactSubmission", "item", "organization", "team", "user"];
    for (const entityType of types) {
      const result = createReportSchema.safeParse({ ...validInput, entityType });
      expect(result.success).toBe(true);
    }
  });

  it("rejects invalid reason", () => {
    const result = createReportSchema.safeParse({ ...validInput, reason: "revenge" });
    expect(result.success).toBe(false);
  });

  it("accepts all valid reasons", () => {
    const reasons = ["harassment", "inappropriate", "misinformation", "other", "spam"];
    for (const reason of reasons) {
      const result = createReportSchema.safeParse({ ...validInput, reason });
      expect(result.success).toBe(true);
    }
  });

  it("rejects description exceeding 1000 chars", () => {
    const result = createReportSchema.safeParse({ ...validInput, description: "a".repeat(1001) });
    expect(result.success).toBe(false);
  });

  it("accepts description at max 1000 chars", () => {
    const result = createReportSchema.safeParse({ ...validInput, description: "a".repeat(1000) });
    expect(result.success).toBe(true);
  });
});
