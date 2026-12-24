import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp, type RouteContext } from "#lib/server/http/define-route.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { routeSecurity, type RouteMethod } from "#lib/server/http/route-meta.server.ts";

import { adminHealth, allIntegrations } from "./service.server.ts";

type Handler = (context: RouteContext) => unknown;

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  const route = (method: RouteMethod, path: string, name: string, handler: Handler) => {
    const definition = {
      method,
      path: `/api/admin/integrations${path}`,
      name: `integrations.admin.${name}`,
      security: routeSecurity(method, { access: "admin" }),
    };
    defineRoute(app, definition, async (context) => (await handler(context)) as Record<string, unknown>);
  };

  route("GET", "", "list", ({ query }) => {
    const { limit } = parsePagination({ limit: query["limit"] ?? null }, { limit: 50, maxLimit: 100 });
    const { provider, status } = query;
    return allIntegrations(db, { limit, ...(provider ? { provider } : {}), ...(status ? { status } : {}) });
  });
  route("POST", "/:id/health", "health", ({ req, params }) =>
    adminHealth(db, requirePrincipal(req).userId, params["id"] ?? ""),
  );
  return app;
}
