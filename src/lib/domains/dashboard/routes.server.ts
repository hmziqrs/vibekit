import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { userStats } from "./service.server.ts";

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/stats",
      name: "dashboard.stats",
      security: routeSecurity("GET", { access: "session-or-key" }),
    },
    ({ req }) => userStats(db, requirePrincipal(req).userId),
  );
  return app;
}
