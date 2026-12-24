import { lookup } from "node:dns/promises";
import http, { type IncomingMessage, type RequestOptions } from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

export class SafeFetchError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "SafeFetchError";
  }
}

export interface SafeFetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string | Uint8Array;
  timeoutMs?: number;
  allowHttp?: boolean;
  resolve?: (host: string) => Promise<string[]>;
}

const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

const blocked = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(network, prefix, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  return family !== 0 && !blocked.check(address, family === 6 ? "ipv6" : "ipv4");
}

async function lookupAll(host: string): Promise<string[]> {
  const records = await lookup(host, { all: true });
  return records.map((record) => record.address);
}

function parseTarget(input: string | URL, allowHttp: boolean): URL {
  if (!URL.canParse(input)) throw new SafeFetchError("The URL is not valid");
  const url = new URL(input);
  if (url.protocol !== "https:" && !(allowHttp && url.protocol === "http:")) {
    throw new SafeFetchError("The URL protocol is not allowed");
  }
  if (url.username || url.password) throw new SafeFetchError("The URL must not hold credentials");
  return url;
}

export async function checkedAddress(url: URL, resolve: (host: string) => Promise<string[]> = lookupAll) {
  const [first] = await checkedAddresses(url, resolve);
  return first;
}

async function checkedAddresses(url: URL, resolve: (host: string) => Promise<string[]> = lookupAll) {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [host] : await resolve(host);
  const [first] = addresses;
  if (first === undefined || !addresses.every(isPublicAddress)) {
    throw new SafeFetchError("The URL does not resolve to a public address");
  }
  return [first, ...addresses.slice(1)] as const;
}

const UNREACHED = new Set(["EADDRNOTAVAIL", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH"]);

async function sendToFirstReachable(
  url: URL,
  addresses: readonly string[],
  init: SafeFetchInit,
  signal: AbortSignal,
): Promise<Response> {
  const [address = "", ...others] = addresses;
  try {
    return await sendPinned(url, address, init, signal);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (others.length === 0 || !code || !UNREACHED.has(code)) throw error;
    return sendToFirstReachable(url, others, init, signal);
  }
}

function toResponse(message: IncomingMessage, chunks: Buffer[]): Response {
  const headers = new Headers();
  for (const [name, value] of Object.entries(message.headers)) {
    for (const entry of [value ?? []].flat()) headers.append(name, entry);
  }
  const status = message.statusCode ?? 502;
  const body = NULL_BODY_STATUSES.has(status) ? null : Buffer.concat(chunks);
  return new Response(body, { status, headers });
}

export function sendPinned(url: URL, address: string, init: SafeFetchInit, signal: AbortSignal): Promise<Response> {
  const family = isIP(address);
  const pinned: LookupFunction = (_host, options, callback) => {
    if (options.all) callback(null, [{ address, family }]);
    else callback(null, address, family);
  };
  const options: RequestOptions = {
    agent: false,
    method: init.method ?? "GET",
    headers: init.headers ?? {},
    lookup: pinned,
    signal,
  };
  const transport = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const request = transport.request(url, options, (message) => {
      const chunks: Buffer[] = [];
      message.on("data", (chunk: Buffer) => chunks.push(chunk));
      message.on("error", reject);
      message.on("end", () => resolve(toResponse(message, chunks)));
    });
    request.on("error", reject);
    request.end(init.body);
  });
}

export async function safeFetch(input: string | URL, init: SafeFetchInit = {}): Promise<Response> {
  const url = parseTarget(input, init.allowHttp ?? false);
  const signal = AbortSignal.timeout(init.timeoutMs ?? 5000);
  const expired = new Promise<never>((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(new SafeFetchError("The request timed out")), { once: true });
  });
  const run = async () => sendToFirstReachable(url, await checkedAddresses(url, init.resolve), init, signal);
  try {
    return await Promise.race([run(), expired]);
  } catch (error) {
    if (error instanceof SafeFetchError) throw error;
    throw new SafeFetchError("The request failed", { cause: error });
  }
}
