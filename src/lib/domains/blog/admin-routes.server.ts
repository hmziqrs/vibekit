import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { publishDue } from "./publish-due.server.ts";

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  const security = routeSecurity("POST", { access: "admin", rateLimit: rateLimitRule("admin-publish", 5) });
  const definition = {
    method: "POST",
    path: "/api/admin/publish-scheduled",
    name: "blog.admin.publish-scheduled",
    security,
  } as const;
  defineRoute(app, definition, () => publishDue(db));
  return app;
}
