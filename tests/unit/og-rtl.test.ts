import { Resvg } from "@resvg/resvg-js";
import { afterEach, describe, expect, test } from "bun:test";

import { arabicFontFiles } from "#lib/domains/site-index/arabic-font.server.ts";
import { rtlRuns } from "#lib/domains/site-index/og-rtl.server.ts";
import { renderCard } from "#lib/domains/site-index/og.server.ts";
import { getLocale, overwriteGetLocale } from "#lib/paraglide/runtime.js";
import { pageHead } from "#src/routes/(public)/head.ts";

const original = getLocale;
afterEach(() => overwriteGetLocale(original));

const urdu = (text: string) => [`\u2067${text}\u2069`, "Noto Sans Arabic"];
const latin = (text: string) => [text, "Onest"];
const runs = (line: string) => rtlRuns(line).map(({ text, family }) => [text, family]);

describe("Urdu social cards", () => {
  test("give Urdu and Latin words of one line their own font", () => {
    expect(runs("Bun پر SvelteKit SaaS اسٹارٹر: تصدیق۔")).toEqual([
      latin("Bun"),
      urdu("پر"),
      latin("SvelteKit SaaS"),
      urdu("اسٹارٹر"),
      latin(":"),
      urdu("تصدیق۔"),
    ]);
  });

  test("mirror a bracket that opens around Urdu, not one around a number", () => {
    expect(runs("(نیا) (2026)")).toEqual([latin(")"), urdu("نیا"), latin("("), latin("(2026)")]);
  });

  test("have an Arabic font that resvg can draw with", async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><text x="10" y="60" font-family="Noto Sans Arabic" font-size="40">اردو</text></svg>`;
    const fontFiles = await arabicFontFiles();
    const box = new Resvg(svg, { font: { fontFiles, loadSystemFonts: false } }).getBBox();
    expect(box?.width).toBeGreaterThan(40);
  });

  test("render at the social card size", async () => {
    const png = await renderCard({ path: "/ur/features", title: "خصوصیات", description: "Bun پر SvelteKit اسٹارٹر۔" });
    const header = new DataView(png.buffer, png.byteOffset);
    expect([header.getUint32(16), header.getUint32(20)]).toEqual([1200, 630]);
  });

  test("are what Urdu page heads point at, unless the page brings its own image", () => {
    overwriteGetLocale(() => "ur");
    expect(pageHead("t", "d", "/features").image.src).toBe("/ur/og/features.png");
    expect(pageHead("t", "d", "/").image.src).toBe("/ur/og.png");
    expect(pageHead("t", "d", "/blog/a", "/cdn/blog/cover.png").image.src).toBe("/cdn/blog/cover.png");
  });
});
