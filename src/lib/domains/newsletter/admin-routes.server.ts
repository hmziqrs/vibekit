import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { deleteSubscriber, listSubscribers, subscriberStats } from "./service.server.ts";

const access = "admin";
const ROOT = "/api/admin/newsletter";

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  const security = routeSecurity("GET", { access });
  defineRoute(
    app,
    { method: "GET", path: `${ROOT}/subscribers`, name: "newsletter.admin.subscribers", security },
    async ({ query }) => {
      const { page, limit, offset } = parsePagination(
        { page: query["page"] ?? null, limit: query["limit"] ?? null },
        { limit: 25, maxLimit: 100 },
      );
      const status = query["status"];
      const result = await listSubscribers(db, { limit, offset, ...(status ? { status } : {}) });
      return { page, ...result };
    },
  );
  defineRoute(app, { method: "GET", path: `${ROOT}/stats`, name: "newsletter.admin.stats", security }, () =>
    subscriberStats(db),
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: `${ROOT}/subscribers/:id`,
      name: "newsletter.admin.delete",
      security: routeSecurity("DELETE", { access }),
    },
    async ({ req, params }) => {
      await deleteSubscriber(db, requirePrincipal(req).userId, params["id"] ?? "");
      return { success: true };
    },
  );
  return app;
}
