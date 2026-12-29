import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";
import { validated } from "#lib/server/http/validated.server.ts";

import { createAnnouncementSchema, updateAnnouncementSchema } from "./contract.ts";
import { createAnnouncement, deleteAnnouncement, listAnnouncements, updateAnnouncement } from "./service.server.ts";

const access = "admin";
const ROOT = "/api/admin/announcements";
const PAGE_SIZE = 20;

const actorOf = (request: Request) => requirePrincipal(request).userId;
const limited = (limit: number) => rateLimitRule("announcement", limit, 60_000);

function mountWrites(app: ApiApp, { db }: Deps): void {
  defineRoute(
    app,
    {
      method: "POST",
      path: ROOT,
      name: "announcements.admin.create",
      security: routeSecurity("POST", { access, rateLimit: limited(10) }),
    },
    async ({ req, body }) => {
      const id = await createAnnouncement(db, actorOf(req), validated(createAnnouncementSchema, body));
      return Response.json({ id }, { status: 201 });
    },
  );
  defineRoute(
    app,
    {
      method: "PATCH",
      path: `${ROOT}/:id`,
      name: "announcements.admin.update",
      security: routeSecurity("PATCH", { access, rateLimit: limited(20) }),
    },
    async ({ req, params, body }) => {
      const id = params["id"] ?? "";
      const changes = validated(updateAnnouncementSchema, body);
      await updateAnnouncement(db, { actorId: actorOf(req), id, changes });
      return { id };
    },
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: `${ROOT}/:id`,
      name: "announcements.admin.delete",
      security: routeSecurity("DELETE", { access, rateLimit: limited(10) }),
    },
    async ({ req, params }) => {
      await deleteAnnouncement(db, actorOf(req), params["id"] ?? "");
      return { success: true };
    },
  );
}

export function mount(app: ApiApp, deps: Deps): ApiApp {
  const security = routeSecurity("GET", { access });
  defineRoute(app, { method: "GET", path: ROOT, name: "announcements.admin.list", security }, async ({ query }) => {
    const { page, limit, offset } = parsePagination({ page: query["page"] ?? null }, { limit: PAGE_SIZE });
    const result = await listAnnouncements(deps.db, { limit, offset });
    return { ...result, limit, page };
  });
  mountWrites(app, deps);
  return app;
}
