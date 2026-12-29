import type { Deps } from "#lib/server/deps.server.ts";
import { NotFoundError } from "#lib/server/errors.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";
import { validated } from "#lib/server/http/validated.server.ts";

import {
  createFeatureFlagSchema,
  listFeatureFlagsSchema,
  toggleFeatureFlagSchema,
  updateFeatureFlagSchema,
} from "./contract.ts";
import {
  createFlag,
  deleteFlag,
  getFeatureFlag,
  killFlag,
  listFeatureFlags,
  toggleFlag,
  updateFlag,
} from "./service.server.ts";

const access = "admin";
const ROOT = "/api/admin/feature-flags";

const actorOf = (request: Request) => requirePrincipal(request).userId;
const keyOf = (params: Record<string, string>) => params["key"] ?? "";

function mountReads(app: ApiApp, { db }: Deps): void {
  defineRoute(
    app,
    { method: "GET", path: ROOT, name: "feature-flags.admin.list", security: routeSecurity("GET", { access }) },
    async ({ query }) => {
      const parsed = listFeatureFlagsSchema.safeParse(query);
      return { flags: await listFeatureFlags(db, parsed.success ? parsed.data : undefined) };
    },
  );
  defineRoute(
    app,
    {
      method: "GET",
      path: `${ROOT}/:key`,
      name: "feature-flags.admin.get",
      security: routeSecurity("GET", { access }),
    },
    async ({ params }) => {
      const flag = await getFeatureFlag(db, keyOf(params));
      if (!flag) throw new NotFoundError();
      return flag;
    },
  );
}

function mountWrites(app: ApiApp, { db }: Deps): void {
  defineRoute(
    app,
    { method: "POST", path: ROOT, name: "feature-flags.admin.create", security: routeSecurity("POST", { access }) },
    async ({ req, body }) => {
      const flag = await createFlag(db, actorOf(req), validated(createFeatureFlagSchema, body));
      return Response.json(flag, { status: 201 });
    },
  );
  defineRoute(
    app,
    {
      method: "PATCH",
      path: `${ROOT}/:key`,
      name: "feature-flags.admin.update",
      security: routeSecurity("PATCH", { access }),
    },
    ({ req, params, body }) => updateFlag(db, actorOf(req), keyOf(params), validated(updateFeatureFlagSchema, body)),
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: `${ROOT}/:key`,
      name: "feature-flags.admin.delete",
      security: routeSecurity("DELETE", { access }),
    },
    ({ req, params }) => deleteFlag(db, actorOf(req), keyOf(params)),
  );
}

function mountSwitches(app: ApiApp, { db }: Deps): void {
  defineRoute(
    app,
    {
      method: "POST",
      path: `${ROOT}/:key/toggle`,
      name: "feature-flags.admin.toggle",
      security: routeSecurity("POST", { access }),
    },
    ({ req, params, body }) => {
      const { enabled } = validated(toggleFeatureFlagSchema, body);
      return toggleFlag(db, actorOf(req), keyOf(params), enabled);
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: `${ROOT}/:key/kill-switch`,
      name: "feature-flags.admin.kill-switch",
      security: routeSecurity("POST", { access }),
    },
    ({ req, params }) => killFlag(db, actorOf(req), keyOf(params)),
  );
}

export function mount(app: ApiApp, deps: Deps): ApiApp {
  mountReads(app, deps);
  mountWrites(app, deps);
  mountSwitches(app, deps);
  return app;
}
