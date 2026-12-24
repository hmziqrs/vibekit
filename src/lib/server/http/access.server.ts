import { getSessionCookie } from "better-auth/cookies";

import { hasScope } from "#lib/domains/api-keys/service.server.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { rateLimitAddress } from "#lib/server/http/client-ip.server.ts";
import { errorResponse } from "#lib/server/http/errors.server.ts";
import type { ApiKeyPrincipal, Identity, SessionPrincipal } from "#lib/server/http/principal.server.ts";
import { checkRateLimit, rateLimitHeaders } from "#lib/server/http/rate-limit.server.ts";
import type { Access, RouteSecurity } from "#lib/server/http/route-meta.server.ts";

const API_KEY_WINDOW_MS = 60_000;
const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const BROWSER_FORM_TYPES = new Set([
  "",
  "application/x-sveltekit-formdata",
  "application/x-www-form-urlencoded",
  "multipart/form-data",
  "text/ping",
  "text/plain",
]);
const KEY_RESOURCES: [RegExp, string][] = [
  [/^\/api\/items(\/|$)/, "items"],
  [/^\/api\/billing(\/|$)/, "billing"],
  [/^\/api\/invitations(\/|$)/, "organizations"],
];

export function isDeclaredOversized(request: Request, limit: number): boolean {
  return Number(request.headers.get("content-length") ?? 0) > limit;
}

export function requiredScope(method: string, pathname: string): string {
  if (method === "DELETE" && /^\/api\/items\/[^/]+\/?$/.test(pathname)) return "delete:items";
  const resource = KEY_RESOURCES.find(([pattern]) => pattern.test(pathname))?.[1];
  if (!resource) return "admin";
  return `${method === "GET" || method === "HEAD" ? "read" : "write"}:${resource}`;
}

function forbidden(message: string): Response {
  return errorResponse(403, "forbidden", message);
}

const refusedOrigin = (): Response => forbidden("Origin check failed.");

export interface FormPost {
  request: Request;
  selfOrigin: string;
  api: boolean;
  access: Access | undefined;
}

export function checkFormOrigin({ request, selfOrigin, api, access }: FormPost): Response | null {
  if (!UNSAFE_METHODS.has(request.method)) return null;
  const type = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  if (!BROWSER_FORM_TYPES.has(type)) return null;
  if (api && request.headers.get("authorization")?.startsWith("Bearer ")) return null;
  if (access === "signed:unsubscribe") return null;
  const sent = request.headers.get("origin");
  if (sent === selfOrigin || (sent === null && !request.headers.has("cookie"))) return null;
  return refusedOrigin();
}

function enforceKey(key: ApiKeyPrincipal, access: Access, request: Request): Response | null {
  if (access === "admin") return forbidden("Forbidden");
  if (access !== "session-or-key") return errorResponse(401, "unauthorized", "Unauthorized");
  const scope = requiredScope(request.method, new URL(request.url).pathname);
  return hasScope(key.scopes, scope) ? null : forbidden(`API key missing scope: ${scope}`);
}

function enforceAdmin(session: SessionPrincipal): Response | null {
  if (session.role !== "admin") return forbidden("Forbidden");
  return session.twoFactorEnabled ? null : forbidden("Two-factor authentication is required for admin access");
}

export function enforceAccess({ principal }: Identity, access: Access, request: Request): Response | null {
  if (access === "public" || access.startsWith("signed:")) return null;
  if (principal.kind === "api-key") return enforceKey(principal, access, request);
  if (principal.kind === "anonymous") return errorResponse(401, "unauthorized", "Unauthorized");
  return access === "admin" ? enforceAdmin(principal) : null;
}

export interface RateLimitOutcome {
  refused: Response | null;
  headers: Record<string, string>;
}

export function enforceRateLimits(
  db: Db,
  { principal, clientAddress }: Identity,
  security: RouteSecurity,
): RateLimitOutcome {
  const keyed = principal.kind === "api-key" && security.access === "session-or-key" ? principal : null;
  const buckets = [];
  if (keyed?.rateLimit) {
    buckets.push({ key: `apikey:${keyed.keyId}`, limit: keyed.rateLimit, windowMs: API_KEY_WINDOW_MS });
  }
  if (security.rateLimit) {
    const { name, limit, windowMs } = security.rateLimit;
    const session = principal.kind === "session" ? principal : keyed;
    const subject = session ? session.userId : `ip:${rateLimitAddress(clientAddress)}`;
    buckets.push({ key: `${name}:${subject}`, limit, windowMs });
  }
  let headers: Record<string, string> = {};
  for (const bucket of buckets) {
    const result = checkRateLimit(db, bucket);
    headers = rateLimitHeaders(result);
    if (!result.allowed) {
      return { refused: errorResponse(429, "rate_limited", "Too many requests", { headers }), headers };
    }
  }
  return { refused: null, headers };
}

export function checkOrigin(request: Request, origin: string): Response | null {
  if (!UNSAFE_METHODS.has(request.method)) return null;
  if (request.headers.get("authorization")?.startsWith("Bearer ")) return null;
  if (!getSessionCookie(request)) return null;
  const sent = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  const allowed = sent === null ? site === "same-origin" || site === "none" : sent === new URL(origin).origin;
  return allowed ? null : refusedOrigin();
}
