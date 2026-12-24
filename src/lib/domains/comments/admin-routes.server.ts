import type { z } from "zod/v4";

import { moderateCommentSchema } from "#lib/domains/comments/contract.ts";
import {
  commentStats,
  listCommentsForModeration,
  moderateComment,
  removeCommentAsAdmin,
} from "#lib/domains/comments/service.server.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";

const access = "admin";
const STATUSES = ["approved", "pending", "rejected", "spam"] as const;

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
      path: "/api/admin/comments",
      name: "comments.admin.list",
      security: routeSecurity("GET", { access }),
    },
    async ({ url }) => {
      const query = url.searchParams;
      const { limit, offset, page } = parsePagination(
        { limit: query.get("limit"), page: query.get("page") },
        { limit: 25 },
      );
      const requested = query.get("status");
      const found = await listCommentsForModeration(db, {
        limit,
        offset,
        sortBy: query.get("sortBy") ?? "createdAt",
        sortDir: query.get("sortDir") === "asc" ? "asc" : "desc",
        status: STATUSES.find((status) => status === requested),
      });
      return { comments: found.comments, page, total: found.total };
    },
  );
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/admin/comments/stats",
      name: "comments.admin.stats",
      security: routeSecurity("GET", { access }),
    },
    () => commentStats(db),
  );
  defineRoute(
    app,
    {
      method: "PATCH",
      path: "/api/admin/comments/:id/moderate",
      name: "comments.admin.moderate",
      security: routeSecurity("PATCH", { access }),
    },
    async ({ req, params, body }) => {
      const input = parseBody(moderateCommentSchema, body);
      await moderateComment(db, requirePrincipal(req).userId, params["id"] ?? "", input);
      return { success: true };
    },
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: "/api/admin/comments/:id",
      name: "comments.admin.delete",
      security: routeSecurity("DELETE", { access }),
    },
    async ({ req, params }) => {
      await removeCommentAsAdmin(db, requirePrincipal(req).userId, params["id"] ?? "");
      return { success: true };
    },
  );
  return app;
}
