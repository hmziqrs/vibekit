import { sanitize } from "isomorphic-dompurify";

import { BadRequestError } from "#lib/server/errors.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { safeFetch } from "#lib/server/http/safe-fetch.server.ts";
import { createLogger } from "#lib/server/logger.ts";
import { escapeHtmlNullable } from "#lib/utils/escape-html.ts";

const logger = createLogger("link-preview");
const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; VibekitBot/1.0)" };

const OEMBED_PROVIDERS: Record<string, string> = {
  "facebook.com": "https://graph.facebook.com/v18.0/oembed?url={url}",
  "instagram.com": "https://graph.facebook.com/v18.0/instagram_oembed?url={url}",
  "reddit.com": "https://www.reddit.com/oembed?url={url}",
  "tiktok.com": "https://www.tiktok.com/oembed?url={url}",
  "twitter.com": "https://publish.twitter.com/oembed?url={url}",
  "vimeo.com": "https://vimeo.com/api/oembed.json?url={url}",
  "x.com": "https://publish.twitter.com/oembed?url={url}",
  "youtu.be": "https://www.youtube.com/oembed?url={url}&format=json",
  "youtube.com": "https://www.youtube.com/oembed?url={url}&format=json",
};

interface OEmbed {
  height?: unknown;
  html?: unknown;
  provider_name?: string;
  thumbnail_url?: string;
  title?: string;
  width?: unknown;
}

export function sanitizeEmbedHtml(html: string): string {
  return sanitize(html, {
    ALLOWED_TAGS: ["a", "blockquote", "br", "cite", "div", "em", "iframe", "p", "span", "strong"],
    ALLOWED_ATTR: [
      "allow",
      "allowfullscreen",
      "class",
      "dir",
      "frameborder",
      "height",
      "href",
      "lang",
      "src",
      "title",
      "width",
    ],
    ADD_URI_SAFE_ATTR: ["allow", "allowfullscreen", "dir", "frameborder", "height", "lang", "width"],
    ALLOWED_URI_REGEXP: /^https:\/\//i,
    ALLOW_DATA_ATTR: false,
  });
}

function directEndpoint(url: string): string | undefined {
  const hostname = new URL(url).hostname.toLowerCase();
  const match = Object.entries(OEMBED_PROVIDERS).find(
    ([domain]) => hostname === domain || hostname.endsWith(`.${domain}`),
  );
  return match?.[1].replace("{url}", encodeURIComponent(url));
}

function extractMeta(html: string, property: string): string | null {
  const after = new RegExp(`<meta\\s+(?:property|name)=["']${property}["']\\s+content=["']([^"']*)["']`, "i");
  const before = new RegExp(`<meta\\s+content=["']([^"']*)["']\\s+(?:property|name)=["']${property}["']`, "i");
  return html.match(after)?.[1] ?? html.match(before)?.[1] ?? null;
}

function extractTitle(html: string): string | null {
  return html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() ?? null;
}

function extractOembedLink(html: string): string | null {
  const typeFirst = /<link[^>]+type=["']application\/json\+oembed["'][^>]+href=["']([^"']+)["']/i;
  const hrefFirst = /<link[^>]+href=["']([^"']+)["'][^>]+type=["']application\/json\+oembed["']/i;
  return html.match(typeFirst)?.[1] ?? html.match(hrefFirst)?.[1] ?? null;
}

const get = (url: string) => safeFetch(url, { allowHttp: true, headers: HEADERS });

async function readOembed(endpoint: string): Promise<OEmbed | null> {
  try {
    const response = await get(endpoint);
    return response.ok ? ((await response.json()) as OEmbed) : null;
  } catch (error) {
    logger.warn("oEmbed fetch failed", { error });
    return null;
  }
}

function embedFields(oembed: OEmbed) {
  return {
    embedHtml: typeof oembed.html === "string" ? sanitizeEmbedHtml(oembed.html) : undefined,
    height: oembed.height ? Number(oembed.height) : undefined,
    width: oembed.width ? Number(oembed.width) : undefined,
  };
}

function directPreview(oembed: OEmbed) {
  return {
    ...embedFields(oembed),
    description: null,
    image: escapeHtmlNullable(oembed.thumbnail_url),
    siteName: escapeHtmlNullable(oembed.provider_name),
    title: escapeHtmlNullable(oembed.title),
  };
}

function pagePreview(html: string, oembed: OEmbed | null) {
  return {
    ...(oembed ? embedFields(oembed) : {}),
    description: escapeHtmlNullable(extractMeta(html, "og:description")),
    image: escapeHtmlNullable(oembed?.thumbnail_url ?? extractMeta(html, "og:image")),
    siteName: escapeHtmlNullable(extractMeta(html, "og:site_name") ?? oembed?.provider_name),
    title: escapeHtmlNullable(extractMeta(html, "og:title") ?? extractTitle(html) ?? oembed?.title),
  };
}

async function fetchPage(url: string): Promise<string> {
  let response: Response;
  try {
    response = await get(url);
  } catch {
    throw new BadRequestError("Failed to fetch URL");
  }
  if (!response.ok) throw new ApiError(502, "upstream_failed", "Failed to fetch URL");
  return response.text();
}

export async function linkPreview(url: string) {
  const endpoint = directEndpoint(url);
  const direct = endpoint ? await readOembed(endpoint) : null;
  if (direct) return directPreview(direct);
  const html = await fetchPage(url);
  const discovered = extractOembedLink(html);
  return pagePreview(html, discovered ? await readOembed(discovered) : null);
}
