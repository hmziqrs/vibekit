import type { SiteEntry } from "@hmziqrs/brand-core/site-index";
import { pageMarkdown, pageText } from "@hmziqrs/brand-core/twins";

import { baseLocale } from "#lib/paraglide/runtime.js";
import { unmaskText } from "#lib/post-markdown.ts";
import site from "#lib/site.ts";

export type TwinFormat = "md" | "txt";

const TYPES: Record<TwinFormat, string> = {
  md: "text/markdown; charset=utf-8",
  txt: "text/plain; charset=utf-8",
};

interface Delivery {
  locale?: string;
  headers?: Record<string, string>;
}

export function twinResponse(format: TwinFormat, entry: SiteEntry, { locale, headers }: Delivery = {}): Response {
  const more = [{ title: site.name, path: "/" }];
  const input = { site: { ...site, baseLocale }, entry, more, ...(locale ? { locale } : {}) };
  const body = format === "md" ? pageMarkdown(input) : unmaskText(pageText(input));
  return new Response(body, { headers: { ...headers, "Content-Type": TYPES[format] } });
}
