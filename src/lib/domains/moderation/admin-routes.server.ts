import { updateReportSchema } from "#lib/domains/moderation/contract.ts";
import { listReports, reportStats, updateReport } from "#lib/domains/moderation/service.server.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";
import { validated } from "#lib/server/http/validated.server.ts";

const access = "admin";

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/admin/reports",
      name: "moderation.admin.reports",
      security: routeSecurity("GET", { access }),
    },
    async ({ url }) => {
      const query = url.searchParams;
      const { limit, offset, page } = parsePagination({ limit: query.get("limit"), page: query.get("page") });
      const found = await listReports(db, {
        entityType: query.get("entityType"),
        status: query.get("status"),
        limit,
        offset,
      });
      return { limit, page, reports: found.reports, total: found.total };
    },
  );
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/admin/reports/stats",
      name: "moderation.admin.stats",
      security: routeSecurity("GET", { access }),
    },
    () => reportStats(db),
  );
  defineRoute(
    app,
    {
      method: "PATCH",
      path: "/api/admin/reports/:id",
      name: "moderation.admin.update",
      security: routeSecurity("PATCH", { access }),
    },
    async ({ req, params, body }) => {
      const input = validated(updateReportSchema, body);
      await updateReport(db, requirePrincipal(req).userId, params["id"] ?? "", input);
      return { success: true };
    },
  );
  return app;
}
