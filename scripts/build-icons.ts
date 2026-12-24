import { webManifest } from "@hmziqrs/brand-core/icon-pack";
import { color, readTheme, svgPaint, toHex } from "@hmziqrs/brand-core/color";
import { logoDefaults } from "@hmziqrs/brand-core/logo";
import { ogCardFor, ogPathFor, renderOgPng, signedSiteFor } from "@hmziqrs/brand-core/og";
import { Resvg } from "@resvg/resvg-js";
import { createRequire } from "node:module";
import { join } from "node:path";
import opentype from "opentype.js";
import pngToIco from "png-to-ico";

import site from "#lib/site.ts";

const require = createRequire(import.meta.url);
const root = join(import.meta.dir, "..");
const output = join(root, "static");
const TILE = 512;
const SYMBOL = "vk";

const corePath = (path: string): string => require.resolve(`@hmziqrs/brand-core/${path}`);
const fontPath = (weight: number): string => corePath(`assets/fonts/onest-latin-${weight}-normal.ttf`);

const css = await Promise.all(["palette.css", "system.css"].map((name) => Bun.file(corePath(name)).text()));
const theme = readTheme(css.join("\n")).dark;
const paint = (token: string): string => svgPaint(color(theme, token === "current" ? "foreground" : token));
const hex = (token: string): string => toHex(color(theme, token).rgb);
const font = opentype.parse(await Bun.file(fontPath(logoDefaults.weight)).arrayBuffer());

function monogram(fontSize: number): { width: number; top: number; bottom: number; svg: string } {
  const run = font.getPath(SYMBOL, 0, 0, fontSize, {
    kerning: true,
    letterSpacing: logoDefaults.tracking,
  });
  const box = run.getBoundingBox();
  const square = logoDefaults.markSize * fontSize;
  const gap = logoDefaults.gap * fontSize;
  const runWidth = box.x2 - box.x1;
  return {
    width: runWidth + gap + square,
    top: Math.min(box.y1, -square),
    bottom: Math.max(box.y2, 0),
    svg: [
      `<path transform="translate(${-box.x1} 0)" d="${run.toPathData(2)}" ${paint(logoDefaults.symbol)}/>`,
      `<rect x="${(runWidth + gap).toFixed(2)}" y="${(-square).toFixed(2)}" width="${square.toFixed(2)}" height="${square.toFixed(2)}" ${paint(logoDefaults.markSquare)}/>`,
    ].join(""),
  };
}

function icon(fontSize: number, radius: number): string {
  const mark = monogram(fontSize);
  const x = (TILE - mark.width) / 2;
  const y = TILE / 2 - (mark.top + mark.bottom) / 2;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TILE} ${TILE}">`,
    `<rect width="${TILE}" height="${TILE}" rx="${radius}" ${paint(logoDefaults.tile)}/>`,
    `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)})">${mark.svg}</g>`,
    "</svg>\n",
  ].join("");
}

const tile = icon(logoDefaults.symbolSize * TILE, (logoDefaults.corner / 100) * TILE);

function fullBleed(content: number): string {
  const unit = monogram(TILE);
  const extent = Math.max(unit.width, unit.bottom - unit.top);
  return icon((TILE * TILE * content) / extent, 0);
}

function png(svg: string, width: number): Uint8Array {
  return new Resvg(svg, { fitTo: { mode: "width", value: width } }).render().asPng();
}

const write = (name: string, data: string | Uint8Array): Promise<number> => Bun.write(join(output, name), data);

const manifestIcons = [
  { src: "icon-192.png", sizes: "192x192", type: "image/png" },
  { src: "icon-512.png", sizes: "512x512", type: "image/png" },
  { src: "maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
];

await write("favicon.svg", tile);
await write("favicon.ico", await pngToIco([16, 32, 48].map((size) => Buffer.from(png(tile, size)))));
await write("apple-touch-icon.png", png(fullBleed(0.66), 180));
await write("icon-192.png", png(tile, 192));
await write("icon-512.png", png(tile, 512));
await write("maskable-512.png", png(fullBleed(0.54), 512));
await write(
  "site.webmanifest",
  webManifest(
    { icons: manifestIcons, background_color: hex("background"), theme_color: hex("foreground") },
    { name: site.name, shortName: site.name, base: "/" },
  ),
);

const pages = [
  { path: "/", title: site.name },
  { path: "/features", title: "Features" },
  { path: "/pricing", title: "Pricing" },
  { path: "/about", title: "About" },
  { path: "/contact", title: "Contact" },
  { path: "/privacy", title: "Privacy Policy" },
  { path: "/terms", title: "Terms of Service" },
  { path: "/waitlist", title: "Waitlist" },
  { path: "/docs", title: "Docs" },
  { path: "/docs/automation", title: "Automation" },
  { path: "/blog", title: "Blog" },
  { path: "/changelog", title: "Changelog" },
];

const renderer = {
  Resvg,
  fontFiles: [400, 500, 600].map(fontPath),
  color,
  svgPaint,
};
const signed = { ...signedSiteFor(site), symbol: SYMBOL };

for (const page of pages) {
  const target = join(output, ogPathFor(page.path));
  await Bun.write(target, renderOgPng(renderer, theme, signed, ogCardFor(page, site)));
}
