import {
  deleteAnyApiKey,
  findAnyApiKey,
  listAllApiKeys,
  revokeAnyApiKey,
} from "#lib/domains/api-keys/service.server.ts";
import { writeAuditLog } from "#lib/server/audit.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { NotFoundError } from "#lib/server/errors.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";

const access = "admin";

function existingKey(db: Db, id: string) {
  const key = findAnyApiKey(db, id);
  if (!key) throw new NotFoundError("API key not found");
  return key;
}

function mountList(app: ApiApp, { db }: Deps): void {
  const security = routeSecurity("GET", { access });
  defineRoute(
    app,
    { method: "GET", path: "/api/admin/api-keys", name: "api-keys.admin.list", security },
    ({ query }) => {
      const { limit, offset, page } = parsePagination({ limit: query.limit ?? null, page: query.page ?? null });
      const search = query.search?.trim();
      const status = query.status?.trim();
      const filters = { ...(search ? { search } : {}), ...(status ? { status } : {}), limit, offset };
      const { keys, total } = listAllApiKeys(db, filters);
      return { apiKeys: keys, page, total, totalPages: Math.ceil(total / limit) };
    },
  );
}

function mountMutations(app: ApiApp, { db }: Deps): void {
  const audit = (action: string, id: string, request: Request, key: { name: string; userId: string }) =>
    writeAuditLog(db, {
      action,
      entityId: id,
      entityType: "api_key",
      metadata: { keyName: key.name, userId: key.userId },
      userId: requirePrincipal(request).userId,
    });
  const revoke = routeSecurity("POST", { access });
  defineRoute(
    app,
    { method: "POST", path: "/api/admin/api-keys/:id/revoke", name: "api-keys.admin.revoke", security: revoke },
    async ({ req, params }) => {
      const id = params.id ?? "";
      const key = existingKey(db, id);
      revokeAnyApiKey(db, id);
      await audit("admin.api_key_revoke", id, req, key);
      return { success: true };
    },
  );
  const remove = routeSecurity("DELETE", { access });
  defineRoute(
    app,
    { method: "DELETE", path: "/api/admin/api-keys/:id", name: "api-keys.admin.delete", security: remove },
    async ({ req, params }) => {
      const id = params.id ?? "";
      const key = existingKey(db, id);
      deleteAnyApiKey(db, id);
      await audit("admin.api_key_delete", id, req, key);
      return { success: true };
    },
  );
}

export function mount(app: ApiApp, deps: Deps): ApiApp {
  mountList(app, deps);
  mountMutations(app, deps);
  return app;
}
