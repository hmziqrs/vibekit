import type { z } from "zod/v4";

import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { resolveConfigSchema, updateConfigSchema } from "./contract.ts";
import { getConfigHistory, listConfig, resolveWithDefaults, updateConfig } from "./service.server.ts";

const access = "admin";
const MAX_HISTORY_OFFSET = 10_000;

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body ?? {});
  if (parsed.success) return parsed.data;
  const details = parsed.error.issues.map((issue) => ({ message: issue.message, path: issue.path.join(".") }));
  throw new ApiError(400, "bad_request", "Validation failed", details);
}

function offsetOf(value: string | undefined): number {
  const offset = Number(value ?? 0);
  return Number.isInteger(offset) ? Math.min(MAX_HISTORY_OFFSET, Math.max(0, offset)) : 0;
}

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/admin/config",
      name: "config.admin.list",
      security: routeSecurity("GET", { access }),
    },
    () => listConfig(db),
  );
  defineRoute(
    app,
    {
      method: "PATCH",
      path: "/api/admin/config/:key",
      name: "config.admin.update",
      security: routeSecurity("PATCH", { access, rateLimit: rateLimitRule("config", 20) }),
    },
    ({ req, params, body }) => {
      const { value } = parse(updateConfigSchema, body);
      return updateConfig(db, requirePrincipal(req).userId, params["key"] ?? "", value);
    },
  );
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/admin/config/history",
      name: "config.admin.history",
      security: routeSecurity("GET", { access }),
    },
    async ({ query }) => {
      const { limit } = parsePagination({ limit: query["limit"] ?? null }, { limit: 50, maxLimit: 100 });
      const offset = offsetOf(query["offset"]);
      return { versions: await getConfigHistory(db, query["key"], { limit, offset }) };
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/admin/config/resolve",
      name: "config.admin.resolve",
      security: routeSecurity("POST", { access }),
    },
    ({ body }) => resolveWithDefaults(db, parse(resolveConfigSchema, body).keys),
  );
  return app;
}
