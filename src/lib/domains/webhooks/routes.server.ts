import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp, type RouteContext } from "#lib/server/http/define-route.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity, type RouteMethod } from "#lib/server/http/route-meta.server.ts";
import { validated } from "#lib/server/integrations/validated.server.ts";

import { createWebhookEndpointSchema, updateWebhookEndpointSchema } from "./contract.ts";
import {
  addEndpoint,
  editEndpoint,
  endpointDeliveries,
  listWebhookEndpoints,
  regenerateSecret,
  removeEndpoint,
  testEndpoint,
} from "./service.server.ts";

type Handler = (context: RouteContext) => unknown;
type Limit = [name: string, limit: number];

const userIdOf = ({ req }: RouteContext) => requirePrincipal(req).userId;
const idOf = ({ params }: RouteContext) => params["id"] ?? "";

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  const route = (method: RouteMethod, path: string, name: string, handler: Handler, limit?: Limit) => {
    const security = routeSecurity(method, {
      access: "session-or-key",
      rateLimit: limit ? rateLimitRule(...limit) : null,
    });
    const definition = { method, path: `/api/webhooks${path}`, name: `webhooks.${name}`, security };
    defineRoute(app, definition, async (context) => (await handler(context)) as Record<string, unknown>);
  };

  route("GET", "", "list", async (context) => ({ endpoints: await listWebhookEndpoints(db, userIdOf(context)) }));
  route(
    "POST",
    "",
    "create",
    async (context) => {
      const input = validated(createWebhookEndpointSchema, context.body);
      return Response.json(await addEndpoint(db, userIdOf(context), input), { status: 201 });
    },
    ["webhook-create", 10],
  );
  route(
    "PATCH",
    "/:id",
    "update",
    (context) =>
      editEndpoint(db, userIdOf(context), idOf(context), validated(updateWebhookEndpointSchema, context.body)),
    ["webhook-mutate", 10],
  );
  route("DELETE", "/:id", "delete", (context) => removeEndpoint(db, userIdOf(context), idOf(context)), [
    "webhook-mutate",
    10,
  ]);
  route("POST", "/:id/test", "test", (context) => testEndpoint(db, userIdOf(context), idOf(context)), [
    "webhook-test",
    5,
  ]);
  route(
    "POST",
    "/:id/regenerate-secret",
    "regenerate-secret",
    (context) => regenerateSecret(db, userIdOf(context), idOf(context)),
    ["webhook-regen", 3],
  );
  route("GET", "/:id/deliveries", "deliveries", (context) => {
    const { limit } = parsePagination({ limit: context.query["limit"] ?? null }, { limit: 50, maxLimit: 100 });
    return endpointDeliveries(db, userIdOf(context), idOf(context), limit);
  });
  return app;
}
