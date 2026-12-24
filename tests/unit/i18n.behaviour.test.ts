import { afterAll, describe, expect, it } from "bun:test";

import { formatDate, formatNumber } from "#lib/i18n.svelte.ts";
import { getTextDirection, overwriteGetLocale } from "#lib/paraglide/runtime.js";

let locale: "en" | "ur" = "en";
overwriteGetLocale(() => locale);
afterAll(() => overwriteGetLocale(() => "en"));

const inLocale = <T>(next: "en" | "ur", format: () => T): T => {
  locale = next;
  return format();
};

const DATE = new Date("2025-03-15T12:00:00Z");
const options: Intl.DateTimeFormatOptions = { month: "long", year: "numeric", timeZone: "UTC" };

describe("i18n formatting", () => {
  it("formats a date in the active locale", () => {
    expect(inLocale("en", () => formatDate(DATE, options))).toBe("March 2025");
    expect(inLocale("ur", () => formatDate(DATE, options))).toBe(new Intl.DateTimeFormat("ur", options).format(DATE));
    expect(inLocale("ur", () => formatDate(DATE, options))).not.toBe("March 2025");
  });

  it("formats numbers and currency in the active locale", () => {
    const usd: Intl.NumberFormatOptions = { style: "currency", currency: "USD" };
    expect(inLocale("en", () => formatNumber(1_234_567.5))).toBe("1,234,567.5");
    expect(inLocale("en", () => formatNumber(9.99, usd))).toBe("$9.99");
    expect(inLocale("ur", () => formatNumber(9.99, usd))).toBe(new Intl.NumberFormat("ur", usd).format(9.99));
  });

  it("marks Urdu right to left and English left to right", () => {
    expect(getTextDirection("ur")).toBe("rtl");
    expect(getTextDirection("en")).toBe("ltr");
  });
});
