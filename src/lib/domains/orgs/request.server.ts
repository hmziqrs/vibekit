import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity, type Access, type RouteMethod } from "#lib/server/http/route-meta.server.ts";

export function userIdOf(request: Request): string {
  return requirePrincipal(request).userId;
}

type Limit = [name: string, limit: number, windowMs?: number];

export function security(method: RouteMethod, access: Access, limit?: Limit) {
  return routeSecurity(method, { access, rateLimit: limit ? rateLimitRule(...limit) : null });
}
