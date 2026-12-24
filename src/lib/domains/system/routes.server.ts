import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { checkHealth } from "./service.server.ts";

export function mount(app: ApiApp, { db, storage }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/health",
      name: "system.health",
      security: routeSecurity("GET", { access: "public" }),
    },
    async () => {
      const report = await checkHealth(db, storage);
      return Response.json(report, { status: report.status === "healthy" ? 200 : 503 });
    },
  );
  return app;
}
