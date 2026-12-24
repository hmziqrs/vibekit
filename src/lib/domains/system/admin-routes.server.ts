import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";
import { runCleanup } from "#lib/server/maintenance/cleanup.server.ts";

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/admin/cleanup",
      name: "system.admin.cleanup",
      security: routeSecurity("POST", { access: "admin", rateLimit: rateLimitRule("admin-cleanup", 5) }),
    },
    () => runCleanup(db),
  );
  return app;
}
