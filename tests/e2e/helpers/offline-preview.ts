import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";

const PUBLIC_ADDRESS = "203.0.113.10";

const oembed = (title: string) => Response.json({ provider_name: "Fixture", title });

const PAGES: Record<string, () => Response> = {
  "github.com": () =>
    new Response('<html><head><meta property="og:title" content="Fixture repository host"></head></html>', {
      headers: { "content-type": "text/html" },
    }),
  "vimeo.com": () => oembed("Fixture Vimeo video"),
  "www.youtube.com": () => oembed("Fixture YouTube video"),
};

const fixture = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: (request) => PAGES[request.headers.get("x-fixture-host") ?? ""]?.() ?? new Response(null, { status: 404 }),
});

const lookup = dns.lookup;
dns.lookup = ((host: string, options: object) =>
  Object.hasOwn(PAGES, host)
    ? Promise.resolve([{ address: PUBLIC_ADDRESS, family: 4 }])
    : lookup(host, options)) as typeof dns.lookup;

const sendLocally = http.request;

function answeredLocally(send: typeof http.request): typeof http.request {
  return ((url: URL, options: http.RequestOptions, answer: (message: http.IncomingMessage) => void) => {
    if (!Object.hasOwn(PAGES, url.hostname)) return send(url, options, answer);
    const { lookup: _pinned, ...rest } = options;
    const local = new URL(`${url.pathname}${url.search}`, fixture.url);
    return sendLocally(local, { ...rest, headers: { "x-fixture-host": url.hostname } }, answer);
  }) as typeof http.request;
}

http.request = answeredLocally(sendLocally);
https.request = answeredLocally(https.request);
syncBuiltinESMExports();
