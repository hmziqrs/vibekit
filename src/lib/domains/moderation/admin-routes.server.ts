import type { z } from "zod/v4";

import { updateReportSchema } from "#lib/domains/moderation/contract.ts";
import { listReports, reportStats, updateReport } from "#lib/domains/moderation/service.server.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";

const access = "admin";

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const details = result.error.issues.map(({ message, path }) => ({ message, path: path.map(String).join(".") }));
  throw new ApiError(400, "bad_request", "Validation failed", details);
}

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
      const input = parseBody(updateReportSchema, body);
      await updateReport(db, requirePrincipal(req).userId, params["id"] ?? "", input);
      return { success: true };
    },
  );
  return app;
}
