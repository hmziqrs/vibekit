import type { z } from "zod/v4";

import { createCommentSchema, updateCommentSchema } from "#lib/domains/comments/contract.ts";
import {
  createComment,
  deleteComment,
  listPublicComments,
  updateComment,
  type Author,
} from "#lib/domains/comments/service.server.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { clientAddressOf, requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";

const access = "session-or-key";

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const details = result.error.issues.map(({ message, path }) => ({ message, path: path.map(String).join(".") }));
  throw new ApiError(400, "bad_request", "Validation failed", details);
}

function authorOf(request: Request): Author {
  const { userId, role } = requirePrincipal(request);
  return { userId, role, ipAddress: clientAddressOf(request), userAgent: request.headers.get("user-agent") };
}

export function mount(app: ApiApp, { db, email, env }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/comments/:id",
      name: "comments.list",
      security: routeSecurity("GET", { access: "public" }),
    },
    async ({ params, url }) => {
      const { limit, offset, page } = parsePagination(
        { limit: url.searchParams.get("limit"), page: url.searchParams.get("page") },
        { limit: 20, maxLimit: 50 },
      );
      const found = await listPublicComments(db, params["id"] ?? "", { limit, offset });
      return { comments: found.comments, page, total: found.total };
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/comments/:id",
      name: "comments.create",
      security: routeSecurity("POST", { access, rateLimit: rateLimitRule("comment-create", 5) }),
    },
    async ({ req, params, body }) => {
      const input = parseBody(createCommentSchema, body);
      const mailing = { email, origin: env.origin };
      const created = await createComment(db, mailing, authorOf(req), params["id"] ?? "", input);
      return Response.json(created, { status: 201 });
    },
  );
  defineRoute(
    app,
    {
      method: "PATCH",
      path: "/api/comments/:id",
      name: "comments.update",
      security: routeSecurity("PATCH", { access, rateLimit: rateLimitRule("comment-mutate", 20) }),
    },
    async ({ req, params, body }) => {
      await updateComment(db, authorOf(req), params["id"] ?? "", parseBody(updateCommentSchema, body));
      return { success: true };
    },
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: "/api/comments/:id",
      name: "comments.delete",
      security: routeSecurity("DELETE", { access, rateLimit: rateLimitRule("comment-mutate", 20) }),
    },
    async ({ req, params }) => {
      await deleteComment(db, requirePrincipal(req), params["id"] ?? "");
      return { success: true };
    },
  );
  return app;
}
