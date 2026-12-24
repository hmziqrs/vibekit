import type { z } from "zod/v4";

import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp, type RouteContext } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity, type RouteMethod } from "#lib/server/http/route-meta.server.ts";

import { createItemSchema, updateItemSchema } from "./contract.ts";
import { createItem, deleteItem, findItem, listItems, updateItem } from "./service.server.ts";

const COLLECTION = "/api/items";
const ONE = "/api/items/:id";
const MAX_LIMIT = 100;

function security(method: RouteMethod, bucket?: string, limit?: number) {
  return routeSecurity(method, {
    access: "session-or-key",
    rateLimit: bucket ? rateLimitRule(bucket, limit) : null,
  });
}

function validated<Schema extends z.ZodType>(schema: Schema, body: unknown): z.infer<Schema> {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const details = result.error.issues.map(({ message, path }) => ({ message, path: path.map(String).join(".") }));
  throw new ApiError(400, "bad_request", "Validation failed", details);
}

function invalid(name: string): ApiError {
  return new ApiError(400, "bad_request", "Validation failed", [{ message: "Must be an integer", path: name }]);
}

function integer(query: Record<string, string>, name: string, fallback: number): number {
  const raw = query[name];
  if (!raw) return fallback;
  if (!/^-?\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) throw invalid(name);
  return Number(raw);
}

function paging(query: Record<string, string>) {
  const page = Math.max(1, integer(query, "page", 1));
  const limit = Math.min(MAX_LIMIT, Math.max(1, integer(query, "limit", 20)));
  if (!Number.isSafeInteger(page * limit)) throw invalid("page");
  return { page, limit };
}

const userIdOf = (request: Request) => requirePrincipal(request).userId;
const targetOf = ({ req, params }: RouteContext) => ({ userId: userIdOf(req), id: params["id"] ?? "" });

export function mount(app: ApiApp, deps: Deps): ApiApp {
  const { db } = deps;
  defineRoute(
    app,
    { method: "GET", path: COLLECTION, name: "items.list", security: security("GET") },
    ({ req, query }) =>
      listItems(db, userIdOf(req), {
        status: query["status"],
        search: query["search"],
        sort: query["sort"],
        ...paging(query),
      }),
  );
  defineRoute(
    app,
    { method: "POST", path: COLLECTION, name: "items.create", security: security("POST", "items-create", 20) },
    async ({ req, body }) => {
      const item = await createItem(deps, userIdOf(req), validated(createItemSchema, body));
      return Response.json({ item }, { status: 201 });
    },
  );
  defineRoute(app, { method: "GET", path: ONE, name: "items.get", security: security("GET") }, (context) => ({
    item: findItem(db, targetOf(context)),
  }));
  defineRoute(
    app,
    { method: "PATCH", path: ONE, name: "items.update", security: security("PATCH", "items-update", 30) },
    async (context) => {
      const target = targetOf(context);
      findItem(db, target);
      return { item: await updateItem(deps, target, validated(updateItemSchema, context.body)) };
    },
  );
  defineRoute(
    app,
    { method: "DELETE", path: ONE, name: "items.delete", security: security("DELETE", "items-delete", 20) },
    async (context) => {
      await deleteItem(deps, targetOf(context));
      return new Response(null, { status: 204 });
    },
  );
  return app;
}
