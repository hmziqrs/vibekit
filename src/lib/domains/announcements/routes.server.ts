import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { activeAnnouncements } from "./service.server.ts";

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  const security = routeSecurity("GET", { access: "public" });
  defineRoute(app, { method: "GET", path: "/api/announcements", name: "announcements.active", security }, () =>
    activeAnnouncements(db),
  );
  return app;
}
