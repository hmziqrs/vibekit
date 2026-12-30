import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp, type RouteContext } from "#lib/server/http/define-route.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity, type Access, type RouteMethod } from "#lib/server/http/route-meta.server.ts";

import { automationManifest } from "./manifest.ts";
import { completeOAuth, connect, disconnect, ownHealth, ownIntegrations, providersFor } from "./service.server.ts";

type Handler = (context: RouteContext) => unknown;

const userIdOf = ({ req }: RouteContext) => requirePrincipal(req).userId;
const paramOf = ({ params }: RouteContext, name: string) => params[name] ?? "";

export function mount(app: ApiApp, deps: Deps): ApiApp {
  const { db, env } = deps;
  const route = (
    method: RouteMethod,
    path: string,
    name: string,
    handler: Handler,
    { access = "session-or-key", mutate = false }: { access?: Access; mutate?: boolean } = {},
  ) => {
    const rateLimit = mutate ? rateLimitRule("integration-mutate", 10) : null;
    const definition = { method, path, name, security: routeSecurity(method, { access, rateLimit }) };
    defineRoute(app, definition, async (context) => (await handler(context)) as Record<string, unknown>);
  };
  const own = "/api/integrations";

  route("GET", "/api/automation/manifest", "integrations.manifest", () => automationManifest(env.origin), {
    access: "public",
  });
  route("GET", `${own}/providers`, "integrations.providers", () => providersFor(deps));
  route("GET", own, "integrations.list", (context) => ownIntegrations(db, userIdOf(context)));
  route(
    "POST",
    `${own}/connect/:provider`,
    "integrations.connect",
    (context) => connect(deps, userIdOf(context), paramOf(context, "provider")),
    { mutate: true },
  );
  route(
    "DELETE",
    `${own}/:id`,
    "integrations.disconnect",
    (context) => disconnect(db, userIdOf(context), paramOf(context, "id")),
    { mutate: true },
  );
  route(
    "POST",
    `${own}/:id/refresh`,
    "integrations.refresh",
    (context) => ownHealth(db, userIdOf(context), paramOf(context, "id")),
    { mutate: true },
  );
  route("GET", `${own}/:id/status`, "integrations.status", (context) =>
    ownHealth(db, userIdOf(context), paramOf(context, "id")),
  );
  route(
    "GET",
    `${own}/callback/:provider`,
    "integrations.callback",
    async (context) => {
      const { code, state } = context.query;
      const location = await completeOAuth(deps, paramOf(context, "provider"), { code, state });
      return new Response(null, { status: 302, headers: { location } });
    },
    { access: "public" },
  );
  return app;
}
