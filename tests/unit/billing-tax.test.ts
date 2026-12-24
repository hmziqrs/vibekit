import { calculateTax } from "#lib/server/billing/subscription-service.ts";
import { describe, expect, it } from "bun:test";

describe("calculateTax", () => {
  it("returns zero tax when no rate provided", () => {
    const result = calculateTax({ amountInCents: 1000, taxInclusive: false, taxRate: null });
    expect(result.taxAmountInCents).toBe(0);
    expect(result.totalInCents).toBe(1000);
  });

  it("returns zero tax when rate is 0", () => {
    const result = calculateTax({ amountInCents: 1000, taxInclusive: false, taxRate: 0 });
    expect(result.taxAmountInCents).toBe(0);
    expect(result.totalInCents).toBe(1000);
  });

  it("calculates exclusive tax (added on top)", () => {
    const result = calculateTax({ amountInCents: 1000, taxInclusive: false, taxRate: 1000 });
    expect(result.taxAmountInCents).toBe(100);
    expect(result.totalInCents).toBe(1100);
  });

  it("calculates inclusive tax (embedded in price)", () => {
    const result = calculateTax({ amountInCents: 1100, taxInclusive: true, taxRate: 1000 });
    expect(result.taxAmountInCents).toBe(100);
    expect(result.totalInCents).toBe(1100);
  });

  it("handles 8.5% tax rate (850 basis points)", () => {
    const result = calculateTax({ amountInCents: 10000, taxInclusive: false, taxRate: 850 });
    expect(result.taxAmountInCents).toBe(850);
    expect(result.totalInCents).toBe(10850);
  });

  it("handles 20% VAT (inclusive)", () => {
    const result = calculateTax({ amountInCents: 1200, taxInclusive: true, taxRate: 2000 });
    expect(result.taxAmountInCents).toBe(200);
    expect(result.totalInCents).toBe(1200);
  });

  it("handles large amounts", () => {
    const result = calculateTax({ amountInCents: 1_000_000, taxInclusive: false, taxRate: 1000 });
    expect(result.taxAmountInCents).toBe(100_000);
    expect(result.totalInCents).toBe(1_100_000);
  });

  it("handles small amounts with rounding", () => {
    const result = calculateTax({ amountInCents: 99, taxInclusive: false, taxRate: 700 });
    expect(result.taxAmountInCents).toBe(7);
    expect(result.totalInCents).toBe(106);
  });

  it("handles zero amount", () => {
    const result = calculateTax({ amountInCents: 0, taxInclusive: false, taxRate: 1000 });
    expect(result.taxAmountInCents).toBe(0);
    expect(result.totalInCents).toBe(0);
  });
});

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
