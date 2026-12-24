import type { z } from "zod/v4";

import { banUserSchema, updateUserSchema } from "#lib/domains/users/contract.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity, type RouteMethod } from "#lib/server/http/route-meta.server.ts";

import { banUser, deleteUser, listUsers, unbanUser, updateUser, userDetail } from "./admin-service.server.ts";

const access = "admin";

function validated<Schema extends z.ZodType>(schema: Schema, body: unknown): z.infer<Schema> {
  const result = schema.safeParse(typeof body === "object" && body !== null ? body : {});
  if (result.success) return result.data;
  const details = result.error.issues.map(({ message, path }) => ({ message, path: path.map(String).join(".") }));
  throw new ApiError(400, "bad_request", "Validation failed", details);
}

function mutation(method: RouteMethod) {
  return routeSecurity(method, { access, rateLimit: rateLimitRule("users-mutate") });
}

function actionOf(request: Request, params: Record<string, string>) {
  return { actorId: requirePrincipal(request).userId, targetId: params["id"] ?? "" };
}

function mountReads(app: ApiApp, { db }: Deps): void {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/admin/users",
      name: "users.admin.list",
      security: routeSecurity("GET", { access }),
    },
    ({ query }) => {
      const { limit, offset } = parsePagination(
        { limit: query["limit"] ?? null, page: query["page"] ?? null },
        { limit: 20, maxLimit: 100 },
      );
      return listUsers(db, { status: query["status"], search: query["search"], limit, offset });
    },
  );
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/admin/users/:id",
      name: "users.admin.detail",
      security: routeSecurity("GET", { access }),
    },
    ({ params }) => userDetail(db, params["id"] ?? ""),
  );
}

function mountMutations(app: ApiApp, deps: Deps): void {
  const { db } = deps;
  defineRoute(
    app,
    { method: "PATCH", path: "/api/admin/users/:id", name: "users.admin.update", security: mutation("PATCH") },
    ({ req, params, body }) => updateUser(deps, actionOf(req, params), validated(updateUserSchema, body)),
  );
  defineRoute(
    app,
    { method: "POST", path: "/api/admin/users/:id/ban", name: "users.admin.ban", security: mutation("POST") },
    async ({ req, params, body }) => {
      await banUser(deps, actionOf(req, params), validated(banUserSchema, body));
      return { success: true };
    },
  );
  defineRoute(
    app,
    { method: "POST", path: "/api/admin/users/:id/unban", name: "users.admin.unban", security: mutation("POST") },
    async ({ req, params }) => {
      await unbanUser(db, actionOf(req, params));
      return { success: true };
    },
  );
  defineRoute(
    app,
    { method: "DELETE", path: "/api/admin/users/:id", name: "users.admin.delete", security: mutation("DELETE") },
    async ({ req, params }) => {
      await deleteUser(db, actionOf(req, params));
      return new Response(null, { status: 204 });
    },
  );
}

export function mount(app: ApiApp, deps: Deps): ApiApp {
  mountReads(app, deps);
  mountMutations(app, deps);
  return app;
}
