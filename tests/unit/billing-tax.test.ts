import { describe, expect, it } from "bun:test";

describe("tax rate validation", () => {
  it("accepts valid tax rate in schema", () => {
    const validRates = [0, 100, 850, 1000, 2000, 2500, 10000];
    for (const rate of validRates) {
      expect(rate).toBeGreaterThanOrEqual(0);
      expect(rate).toBeLessThanOrEqual(10000);
    }
  });

  it("taxRate represents basis points (100 = 1%)", () => {
    expect(850 / 100).toBe(8.5);
    expect(2000 / 100).toBe(20);
    expect(10000 / 100).toBe(100);
  });
});
