import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { ACTIVITY_DEFAULT_LIMIT, ACTIVITY_MAX_LIMIT } from "./contract.ts";
import { listAuditEntries, listSecurityEvents } from "./service.server.ts";

const access = "session-or-key";

function limitOf(value: string | undefined): number {
  const defaults = { limit: ACTIVITY_DEFAULT_LIMIT, maxLimit: ACTIVITY_MAX_LIMIT };
  return parsePagination({ limit: value ?? null }, defaults).limit;
}

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/security-events",
      name: "audit.security-events",
      security: routeSecurity("GET", { access }),
    },
    ({ req, query }) => ({ events: listSecurityEvents(db, requirePrincipal(req).userId, limitOf(query["limit"])) }),
  );
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/audit-log",
      name: "audit.log",
      security: routeSecurity("GET", { access }),
    },
    ({ req, query }) => ({ entries: listAuditEntries(db, requirePrincipal(req).userId, limitOf(query["limit"])) }),
  );
  return app;
}
