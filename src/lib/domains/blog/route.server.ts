import type { z } from "zod/v4";

import { defineRoute, type ApiApp, type RouteContext } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity, type RouteMethod } from "#lib/server/http/route-meta.server.ts";

interface Options {
  limit?: [name: string, limit: number];
  timeoutMs?: number;
}

export function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const details = result.error.issues.map(({ message, path }) => ({ message, path: path.map(String).join(".") }));
  throw new ApiError(400, "bad_request", "Validation failed", details);
}

export const paramOf = ({ params }: RouteContext, name: string): string => params[name] ?? "";

export const userOf = ({ req }: RouteContext): string => requirePrincipal(req).userId;

export function blogRoutes(app: ApiApp) {
  return (
    method: RouteMethod,
    path: string,
    name: string,
    handler: (context: RouteContext) => unknown,
    options: Options = {},
  ) => {
    const security = routeSecurity(method, {
      access: "admin",
      rateLimit: options.limit ? rateLimitRule(...options.limit) : null,
      ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
    });
    const definition = { method, path: `/api/blog${path}`, name: `blog.${name}`, security };
    defineRoute(app, definition, async (context) => (await handler(context)) as Record<string, unknown>);
  };
}
