import { publishDue } from "#lib/server/blog/publish-due.server.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp, type RouteContext } from "#lib/server/http/define-route.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { rateLimitRule, routeSecurity, type RouteMethod } from "#lib/server/http/route-meta.server.ts";
import { NotFoundError } from "#lib/server/errors.ts";

import { listAllDeliveries, processRetryableDeliveries, retryWebhookDelivery } from "./service.server.ts";

type Handler = (context: RouteContext) => unknown;
type Limit = [name: string, limit: number];

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  const route = (method: RouteMethod, path: string, name: string, handler: Handler, limit?: Limit) => {
    const security = routeSecurity(method, { access: "admin", rateLimit: limit ? rateLimitRule(...limit) : null });
    const definition = { method, path: `/api/admin${path}`, name: `webhooks.admin.${name}`, security };
    defineRoute(app, definition, async (context) => (await handler(context)) as Record<string, unknown>);
  };

  route("GET", "/webhooks/deliveries", "deliveries", async ({ query }) => {
    const { limit } = parsePagination({ limit: query["limit"] ?? null }, { limit: 50, maxLimit: 100 });
    const { eventType, status } = query;
    const options = { limit, ...(eventType ? { eventType } : {}), ...(status ? { status } : {}) };
    return { deliveries: await listAllDeliveries(db, options) };
  });
  route("POST", "/webhooks/:deliveryId/retry", "retry", async ({ params }) => {
    const result = await retryWebhookDelivery(db, params["deliveryId"] ?? "");
    if (!result) throw new NotFoundError();
    return result;
  });
  route("POST", "/retry-webhooks", "retry-due", () => processRetryableDeliveries(db), ["admin-webhooks-retry", 5]);
  route("POST", "/publish-scheduled", "publish-scheduled", () => publishDue(db), ["admin-publish", 5]);
  return app;
}
