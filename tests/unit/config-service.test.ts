import { updateConfigSchema } from "#lib/domains/config/contract.ts";
import { describe, expect, it } from "bun:test";

describe("configuration Service Validators", () => {
  describe("updateConfigSchema", () => {
    it("validates a string config value", () => {
      const result = updateConfigSchema.safeParse({ value: "hello" });
      expect(result.success).toBe(true);
    });

    it("validates a boolean string value", () => {
      const result = updateConfigSchema.safeParse({ value: "true" });
      expect(result.success).toBe(true);
    });

    it("rejects missing value", () => {
      const result = updateConfigSchema.safeParse({});
      expect(result.success).toBe(false);
    });

    it("rejects empty value", () => {
      const result = updateConfigSchema.safeParse({ value: "" });
      expect(result.success).toBe(false);
    });
  });
});
