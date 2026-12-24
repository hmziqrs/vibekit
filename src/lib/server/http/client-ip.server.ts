import { isIP } from "node:net";

export const UNKNOWN_ADDRESS = "unknown";
export const DEFAULT_TRUSTED_PROXIES: readonly string[] = ["127.0.0.1", "::1"];

const IPV4_MAPPED = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i;

function normalize(address: string): string {
  return IPV4_MAPPED.exec(address)?.[1] ?? address.toLowerCase();
}

export function parseTrustedProxies(value: string): string[] {
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function clientAddress(
  request: Request,
  peer: string | null,
  trustedProxies: readonly string[] = DEFAULT_TRUSTED_PROXIES,
): string {
  if (!peer) return UNKNOWN_ADDRESS;
  const trusted = new Set(trustedProxies.map(normalize));
  const forwarded = request.headers.get("x-forwarded-for");
  if (!forwarded || !trusted.has(normalize(peer))) return normalize(peer);
  const untrusted = forwarded
    .split(",")
    .map((entry) => normalize(entry.trim()))
    .findLast((entry) => isIP(entry) !== 0 && !trusted.has(entry));
  return untrusted ?? normalize(peer);
}

function groups(part: string): string[] {
  return part === "" ? [] : part.split(":");
}

export function rateLimitAddress(address: string): string {
  if (isIP(address) !== 6) return address;
  const [head = "", tail] = address.split("%")[0]?.toLowerCase().split("::") ?? [];
  const before = groups(head);
  const after = groups(tail ?? "");
  const gap = tail === undefined ? 0 : Math.max(0, 8 - before.length - after.length);
  const prefix = [...before, ...Array.from<string>({ length: gap }).fill("0"), ...after].slice(0, 4);
  return `${prefix.map((group) => Number.parseInt(group, 16).toString(16)).join(":")}::/64`;
}
