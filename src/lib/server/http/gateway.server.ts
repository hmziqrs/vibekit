import type { Handle } from "@sveltejs/kit/hooks";
import { eq } from "drizzle-orm";

import { recordApiKeyUse } from "#lib/domains/api-keys/service.server.ts";
import { resolvePrincipal } from "#lib/domains/auth/principal.ts";
import { systemConfig } from "#lib/server/db/tables/index.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { checkOrigin, enforceAccess, enforceRateLimits, isOversized } from "#lib/server/http/access.server.ts";
import { withHeaders } from "#lib/server/http/api-response.server.ts";
import { authFor } from "#lib/server/http/auth-instance.server.ts";
import { clientAddress, parseTrustedProxies } from "#lib/server/http/client-ip.server.ts";
import { errorResponse } from "#lib/server/http/errors.server.ts";
import { principalOf, setIdentity, type Identity } from "#lib/server/http/principal.server.ts";
import { bundledSvelteKitModules } from "#lib/server/http/route-modules.server.ts";
import { DEFAULT_BODY_LIMIT_BYTES } from "#lib/server/http/route-meta.server.ts";
import { createRouteTable, type RouteTable, type Target } from "#lib/server/http/route-table.server.ts";
import { createLogger } from "#lib/server/logger.ts";
import { mountedApi } from "#src/api.server.ts";

type RequestEvent = Parameters<Handle>[0]["event"];

const STRIPE_WEBHOOK_PATH = "/api/billing/webhooks/stripe";
const MAINTENANCE_EXEMPT = new Set(["GET /api/health", "GET /api/announcements", `POST ${STRIPE_WEBHOOK_PATH}`]);

const STOP_IMPERSONATION = /^\/api\/admin\/users\/[^/]+\/stop-impersonate$/;

const logger = createLogger("gateway");
const tables = new WeakMap<Deps, RouteTable>();

export function isApiRequest({ url, route }: Pick<RequestEvent, "url" | "route">): boolean {
  return url.pathname === "/api" || url.pathname.startsWith("/api/") || (route.id?.startsWith("/api/") ?? false);
}

function isAuthPath(pathname: string): boolean {
  return pathname.startsWith("/api/auth/");
}

function locate(event: RequestEvent): Target | null {
  const { deps } = event.locals;
  let table = tables.get(deps);
  if (!table) {
    table = createRouteTable(mountedApi(deps), bundledSvelteKitModules());
    tables.set(deps, table);
  }
  return table.locate({ method: event.request.method, pathname: event.url.pathname, routeId: event.route.id });
}

function peerOf(event: RequestEvent): string | null {
  try {
    return event.getClientAddress();
  } catch {
    return null;
  }
}

export async function identify(event: RequestEvent, deps: Deps): Promise<void> {
  const auth = authFor(deps);
  const address = clientAddress(event.request, peerOf(event), parseTrustedProxies(deps.env.trustedProxies));
  event.locals.deps = deps;
  event.locals.services = { db: deps.db, storage: deps.storage, email: deps.email, env: deps.env };
  event.locals.auth = auth;
  event.locals.clientAddress = address;
  const resolved = await resolvePrincipal(event.request.headers, auth, deps.db);
  if (resolved.suspended) await auth.api.signOut({ headers: event.request.headers });
  if (resolved.session) event.locals.session = resolved.session;
  if (resolved.user) event.locals.user = resolved.user;
  setIdentity(event.request, { principal: resolved.principal, clientAddress: address });
}

function recordKeyUse(event: RequestEvent, status: number): void {
  const principal = principalOf(event.request);
  if (principal.kind !== "api-key") return;
  const use = {
    apiKeyId: principal.keyId,
    endpoint: event.url.pathname,
    method: event.request.method,
    statusCode: status,
    userAgent: event.request.headers.get("user-agent"),
    ipAddress: event.locals.clientAddress,
  };
  const { db } = event.locals.deps;
  queueMicrotask(() => {
    try {
      recordApiKeyUse(db, use);
    } catch (error) {
      logger.error("API key use was not recorded", { error, keyId: use.apiKeyId });
    }
  });
}

interface Admission {
  refused: Response | null;
  headers: Record<string, string>;
  passed: boolean;
}

function refuse(refused: Response): Admission {
  return { refused, headers: {}, passed: false };
}

function limitRoute(event: RequestEvent, target: Target | null): Admission {
  const { request, locals } = event;
  if (!target?.matched) return { refused: null, headers: {}, passed: true };
  if (!target.security) return refuse(errorResponse(403, "forbidden", "Forbidden"));
  const identity: Identity = { principal: principalOf(request), clientAddress: locals.clientAddress };
  const denied = enforceAccess(identity, target.security.access, request);
  if (denied) return refuse(denied);
  const limited = enforceRateLimits(locals.deps.db, identity, target.security);
  return { ...limited, passed: !limited.refused };
}

function admit(event: RequestEvent, target: Target | null): Admission {
  const { request, locals } = event;
  if (isOversized(request, target?.security?.bodyLimitBytes ?? DEFAULT_BODY_LIMIT_BYTES)) {
    return refuse(errorResponse(413, "payload_too_large", "Payload too large"));
  }
  if (isAuthPath(event.url.pathname)) return { refused: null, headers: {}, passed: true };
  if (target?.kind === "sveltekit" && !target.matched) return refuse(errorResponse(404, "not_found", "Not found"));
  const limited = limitRoute(event, target);
  if (limited.refused || !isApiRequest(event)) return limited;
  const crossSite = checkOrigin(request, locals.deps.env.origin);
  return crossSite ? refuse(crossSite) : limited;
}

export const handleGateway: Handle = async ({ event, resolve }) => {
  if (!event.locals.deps) return resolve(event);
  let target: Target | null;
  try {
    target = locate(event);
  } catch (error) {
    if (!(error instanceof URIError)) throw error;
    return errorResponse(400, "bad_request", "Request path is malformed.");
  }
  if (!isApiRequest(event) && target?.kind !== "sveltekit") return resolve(event);
  const { refused, headers, passed } = admit(event, target);
  const response = withHeaders(refused ?? (await resolve(event)), headers);
  if (passed) recordKeyUse(event, response.status);
  return response;
};

function isMaintenanceExempt(event: RequestEvent): boolean {
  const principal = principalOf(event.request);
  if (principal.kind === "session" && principal.role === "admin" && principal.twoFactorEnabled) return true;
  const impersonating = principal.kind === "session" && Boolean(principal.impersonatorId);
  if (impersonating && event.request.method === "POST" && STOP_IMPERSONATION.test(event.url.pathname)) return true;
  return MAINTENANCE_EXEMPT.has(`${event.request.method} ${event.url.pathname}`);
}

export const handleMaintenance: Handle = ({ event, resolve }) => {
  if (!event.locals.deps || !isApiRequest(event) || isMaintenanceExempt(event)) return resolve(event);
  const row = event.locals.deps.db
    .select({ value: systemConfig.value })
    .from(systemConfig)
    .where(eq(systemConfig.key, "maintenance_mode"))
    .get();
  if (row?.value !== "true") return resolve(event);
  return errorResponse(503, "unavailable", "System is under maintenance. Please try again later.", {
    details: { reason: "maintenance" },
    headers: { "Retry-After": "300" },
  });
};

export const handleDispatch: Handle = ({ event, resolve }) => {
  if (!event.locals.deps || !isApiRequest(event)) return resolve(event);
  return locate(event)?.kind === "hyper" ? mountedApi(event.locals.deps).fetch(event.request) : resolve(event);
};
