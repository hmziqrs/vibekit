import { color, readTheme, svgPaint } from "@hmziqrs/brand-core/color";
import { ogCardFor, renderOgPngAsync, signedSiteFor, type OgEntryLike } from "@hmziqrs/brand-core/og";
import { renderAsync, Resvg } from "@resvg/resvg-js";
import { createRequire } from "node:module";

import site from "#lib/site.ts";

import { hasArabic, renderRtlCard } from "./og-rtl.server.ts";

const MAX_CARDS = 100;

export const OG_SYMBOL = "vk";

const require = createRequire(import.meta.url);

export const corePath = (path: string): string => require.resolve(`@hmziqrs/brand-core/${path}`);
export const fontPath = (weight: number): string => corePath(`assets/fonts/onest-latin-${weight}-normal.ttf`);

let theme: Promise<Record<string, string>> | undefined;

export function ogTheme(): Promise<Record<string, string>> {
  theme ??= Promise.all(["palette.css", "system.css"].map((name) => Bun.file(corePath(name)).text())).then(
    (css) => readTheme(css.join("\n")).dark,
  );
  return theme;
}

export async function renderCard(entry: OgEntryLike): Promise<Buffer> {
  const renderer = { Resvg, renderAsync, fontFiles: [400, 500, 600].map(fontPath), color, svgPaint };
  const signed = { ...signedSiteFor(site), symbol: OG_SYMBOL };
  const card = ogCardFor(entry, site);
  const { title = site.name, description = "" } = entry;
  if (!hasArabic(`${title} ${description}`)) return renderOgPngAsync(renderer, await ogTheme(), signed, card);
  return renderRtlCard({ ctx: renderer, theme: await ogTheme(), site: signed, card, title, lede: description });
}

export function createCardCache(render: (entry: OgEntryLike) => Promise<Buffer>, limit: number) {
  const cards = new Map<string, Promise<Buffer>>();
  return (entry: OgEntryLike): Promise<Buffer> => {
    const key = JSON.stringify([entry.path, entry.title, entry.description, entry.date]);
    const cached = cards.get(key);
    const card = cached ?? render(entry);
    cards.delete(key);
    cards.set(key, card);
    const oldest = cards.keys().next();
    if (cards.size > limit && !oldest.done) cards.delete(oldest.value);
    if (!cached) void card.catch(() => cards.delete(key));
    return card;
  };
}

export const cachedCard = createCardCache(renderCard, MAX_CARDS);
