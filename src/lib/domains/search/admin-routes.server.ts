import type { z } from "zod/v4";

import { deleteSearchIndexSchema, indexDocumentSchema, reindexSchema } from "#lib/domains/search/contract.ts";
import { reindex } from "#lib/domains/search/service.server.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp, type RouteContext } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { routeSecurity, type RouteMethod } from "#lib/server/http/route-meta.server.ts";

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const details = result.error.issues.map(({ message, path }) => ({ message, path: path.map(String).join(".") }));
  throw new ApiError(400, "bad_request", "Validation failed", details);
}

export function mount(app: ApiApp, { db, search }: Deps): ApiApp {
  const route = (method: RouteMethod, path: string, name: string, handler: (context: RouteContext) => unknown) => {
    const security = routeSecurity(method, { access: "admin" });
    const definition = { method, path: `/api/admin/search${path}`, name: `search.admin.${name}`, security };
    defineRoute(app, definition, async (context) => (await handler(context)) as Record<string, unknown>);
  };

  route("POST", "/index", "index", async ({ body }) => {
    await search.index(parse(indexDocumentSchema, body));
    return { indexed: true };
  });
  route("DELETE", "/index", "remove", async ({ body }) => {
    const { entityId, entityType } = parse(deleteSearchIndexSchema, body);
    await search.delete(entityId, entityType);
    return { deleted: true };
  });
  route("POST", "/reindex", "reindex", ({ body }) => reindex(db, parse(reindexSchema, body).entityType));
  return app;
}
