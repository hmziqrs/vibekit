import type { z } from "zod/v4";

import { ApiError } from "#lib/server/http/errors.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity, type Access, type RouteMethod } from "#lib/server/http/route-meta.server.ts";

export function validated<Schema extends z.ZodType>(schema: Schema, body: unknown): z.infer<Schema> {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const details = result.error.issues.map(({ message, path }) => ({ message, path: path.map(String).join(".") }));
  throw new ApiError(400, "bad_request", "Validation failed", details);
}

export function userIdOf(request: Request): string {
  return requirePrincipal(request).userId;
}

type Limit = [name: string, limit: number, windowMs?: number];

export function security(method: RouteMethod, access: Access, limit?: Limit) {
  return routeSecurity(method, { access, rateLimit: limit ? rateLimitRule(...limit) : null });
}
