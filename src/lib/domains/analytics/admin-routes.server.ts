import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { DEFAULT_RANGE_DAYS, MAX_RANGE_DAYS } from "./contract.ts";
import { analyticsOverview, postAnalytics } from "./service.server.ts";

const access = "admin";

function daysOf(value: string | undefined): number {
  const defaults = { limit: DEFAULT_RANGE_DAYS, maxLimit: MAX_RANGE_DAYS };
  return parsePagination({ limit: value ?? null }, defaults).limit;
}

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/admin/analytics/overview",
      name: "analytics.admin.overview",
      security: routeSecurity("GET", { access }),
    },
    ({ query }) => analyticsOverview(db, daysOf(query["days"])),
  );
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/admin/analytics/posts/:postId",
      name: "analytics.admin.post",
      security: routeSecurity("GET", { access }),
    },
    ({ params, query }) => postAnalytics(db, params["postId"] ?? "", daysOf(query["days"])),
  );
  return app;
}
