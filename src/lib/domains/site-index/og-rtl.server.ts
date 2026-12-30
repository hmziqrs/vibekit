import { color, svgPaint } from "@hmziqrs/brand-core/color";
import { ogCardSvg, type OgCardInput, type OgCtx, type SignedSiteLike } from "@hmziqrs/brand-core/og";
import { renderAsync, Resvg } from "@resvg/resvg-js";

import { escapeHtml } from "#lib/utils/escape-html.ts";

import { arabicFontFiles } from "./arabic-font.server.ts";

const WIDTH = 1200;
const HEIGHT = 630;
const RIGHT = WIDTH - 44;
const CENTRE = 300;
const GAP = 16;
const BASELINE = 0.68;
const SPACE = 0.25;
const SLOT = "rtl-slot";
const SLOT_TEXT = new RegExp(`<text [^>]*>${SLOT}</text>`);
const TITLE = { size: 64, weight: 500, lead: 1.5, width: 900, lines: 2, token: "foreground" };
const LEDE = { size: 30, weight: 400, lead: 1.7, width: 820, lines: 3, token: "muted-foreground" };
const RUN =
  /(?<latin>[«(“"[]*[\p{Script=Latin}0-9](?:[^\p{scx=Arabic}]*[\p{Script=Latin}0-9])?[»)”"\]%+]*)|(?<arabic>[\p{scx=Arabic}\u200C\u200D]+(?: +[\p{scx=Arabic}\u200C\u200D]+)*)|(?<mark>[^\s\p{scx=Arabic}\p{Script=Latin}0-9]+)/gu;
const MIRRORED: Record<string, string> = { "«": "»", "»": "«", "(": ")", ")": "(", "[": "]", "]": "[" };

type Style = typeof TITLE;
type Fonts = { font: { fontFiles: string[]; loadSystemFonts: false; defaultFontFamily: string } };

export interface Run {
  text: string;
  family: "Onest" | "Noto Sans Arabic";
  spaced: boolean;
}

export const hasArabic = (text: string): boolean => /\p{Script=Arabic}/u.test(text);

export function rtlRuns(line: string): Run[] {
  return [...line.matchAll(RUN)].map((match) => {
    const { arabic, latin, mark = "" } = match.groups ?? {};
    const spaced = /\s/.test(line.charAt(match.index - 1));
    if (arabic) return { text: `\u2067${arabic}\u2069`, family: "Noto Sans Arabic", spaced };
    const mirrored = [...mark].toReversed().map((character) => MIRRORED[character] ?? character);
    return { text: latin ?? mirrored.join(""), family: "Onest", spaced };
  });
}

// why: resvg shapes a text element with one font, so Urdu and Latin in one element come out as empty boxes.
function place(line: string, style: Style, fonts: Fonts) {
  let edge = RIGHT;
  const texts = rtlRuns(line).map(({ text, family, spaced }) => {
    const attributes = `font-family="${family}" font-weight="${style.weight}" font-size="${style.size}"`;
    const probe = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><text ${attributes}>${escapeHtml(text)}</text></svg>`;
    const box = new Resvg(probe, fonts).getBBox();
    if (!box) throw new Error(`Could not measure ${JSON.stringify(text)}`);
    if (spaced) edge -= style.size * SPACE;
    const x = edge - box.x - box.width;
    edge = x + box.x;
    return { x: x.toFixed(2), attributes, text: escapeHtml(text) };
  });
  return { texts, width: RIGHT - edge };
}

function wrap(text: string, style: Style, fonts: Fonts): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = `${lines.at(-1) ?? ""} ${word}`.trim();
    if (lines.length > 0 && place(joined, style, fonts).width <= style.width) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  if (lines.length <= style.lines) return lines;
  return [...lines.slice(0, style.lines - 1), `${lines[style.lines - 1]}…`];
}

function block(theme: Record<string, string>, fonts: Fonts, title: string, lede: string): string {
  const titles = wrap(title, TITLE, fonts).map((line) => ({ line, style: TITLE }));
  const ledes = wrap(lede, LEDE, fonts).map((line) => ({ line, style: LEDE }));
  const gap = ledes.length > 0 ? GAP : 0;
  const rows = [...titles, ...ledes];
  let top = CENTRE - rows.reduce((sum, { style }) => sum + style.size * style.lead, gap) / 2;
  return rows
    .flatMap(({ line, style }, index) => {
      if (index === titles.length) top += gap;
      const y = (top + style.size * style.lead * BASELINE).toFixed(2);
      top += style.size * style.lead;
      const paint = svgPaint(color(theme, style.token));
      return place(line, style, fonts).texts.map(
        ({ x, attributes, text }) => `<text x="${x}" y="${y}" ${attributes} ${paint}>${text}</text>`,
      );
    })
    .join("\n");
}

export async function renderRtlCard(input: {
  ctx: OgCtx;
  theme: Record<string, string>;
  site: SignedSiteLike;
  card: OgCardInput;
  title: string;
  lede: string;
}): Promise<Buffer> {
  const { ctx, theme, site, card, title, lede } = input;
  const fontFiles = [...(ctx.fontFiles ?? []), ...(await arabicFontFiles())];
  const fonts: Fonts = { font: { fontFiles, loadSystemFonts: false, defaultFontFamily: "Onest" } };
  const frame = ogCardSvg(ctx, theme, site, { ...card, title: SLOT, lede: "" });
  if (!SLOT_TEXT.test(frame)) throw new Error("The card frame has no title to replace");
  const body = frame.replace(SLOT_TEXT, () => block(theme, fonts, title, lede));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">${body}</svg>`;
  return (await renderAsync(svg, fonts)).asPng();
}
