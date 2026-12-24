import { deLocalizeUrl } from "#lib/paraglide/runtime.js";

type Seconds = number;

const MAX_ENTRIES = 500;
const TTL: Seconds = 3600;
const STALE: Seconds = 60;
const BLOG_PATH = /^\/blog(?:\/|$)/;

interface Entry {
  storedAt: number;
  status: number;
  headers: [string, string][];
  body: ArrayBuffer;
  refreshing: boolean;
}

const entries = new Map<string, Entry>();
let generation = 0;

export function blogCacheKey(request: Request, locale: string): string | null {
  if (request.method !== "GET" || (request.headers.get("cookie") ?? "").includes("session_token")) return null;
  const url = new URL(request.url);
  const path = deLocalizeUrl(url).pathname;
  if (!BLOG_PATH.test(path)) return null;
  const params = ["q", "tag", "page"].map((name) => url.searchParams.getAll(name).toSorted());
  return JSON.stringify([path, locale, ...params]);
}

function remember(key: string, entry: Entry): void {
  entries.delete(key);
  entries.set(key, entry);
  const oldest = entries.keys().next();
  if (entries.size > MAX_ENTRIES && !oldest.done) entries.delete(oldest.value);
}

async function fill(key: string, render: () => Promise<Response>): Promise<Response> {
  const started = generation;
  const response = await render();
  if (response.status !== 200 || response.headers.has("set-cookie")) return response;
  const body = await response.arrayBuffer();
  const headers = [...response.headers];
  if (started === generation) {
    remember(key, { storedAt: Date.now(), status: 200, headers, body, refreshing: false });
  }
  return new Response(body, { headers, status: 200 });
}

function replay(entry: Entry): Response {
  return new Response(entry.body.slice(0), { headers: entry.headers, status: entry.status });
}

export async function serveBlogCached(
  request: Request,
  locale: string,
  render: () => Promise<Response>,
): Promise<Response> {
  const key = blogCacheKey(request, locale);
  if (!key) return render();
  const entry = entries.get(key);
  const age = entry ? (Date.now() - entry.storedAt) / 1000 : Infinity;
  if (!entry || age > TTL + STALE) return fill(key, render);
  remember(key, entry);
  if (age > TTL && !entry.refreshing) {
    entry.refreshing = true;
    void fill(key, render).catch(() => {
      entry.refreshing = false;
    });
  }
  return replay(entry);
}

export function clearBlogCache(): void {
  generation++;
  entries.clear();
}
