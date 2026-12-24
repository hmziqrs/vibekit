import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { adminStats } from "./service.server.ts";

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/admin/stats",
      name: "dashboard.admin.stats",
      security: routeSecurity("GET", { access: "admin" }),
    },
    () => adminStats(db),
  );
  return app;
}
