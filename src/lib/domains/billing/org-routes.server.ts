import { requireOrg } from "#lib/domains/orgs/service.server.ts";
import { findLiveSubscription } from "#lib/server/billing/subscription-service.ts";
import { user } from "#lib/server/db/tables/index.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp, type RouteContext } from "#lib/server/http/define-route.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity, type RouteMethod } from "#lib/server/http/route-meta.server.ts";
import { validated } from "#lib/server/integrations/validated.server.ts";
import { eq } from "drizzle-orm";

import { changePlanSchema, checkoutSessionSchema } from "./contract.ts";
import { cancel, changePlan, checkout, listOrgInvoices, reactivate } from "./service.server.ts";

type Handler = (context: RouteContext) => unknown;

export function mount(app: ApiApp, deps: Deps): ApiApp {
  const { db } = deps;
  const route = (method: RouteMethod, path: string, name: string, handler: Handler, limit?: number) => {
    const security = routeSecurity(method, {
      access: "session",
      rateLimit: limit ? rateLimitRule("org-billing", limit) : null,
    });
    const definition = { method, path: `/api/orgs/:orgId/billing/${path}`, name: `billing.org.${name}`, security };
    defineRoute(app, definition, async (context) => (await handler(context)) as Record<string, unknown>);
  };
  const member = ({ req, params }: RouteContext, action: "org.read" | "org.update") =>
    requireOrg(db, { userId: requirePrincipal(req).userId, orgId: params["orgId"] ?? "" }, action);
  const owner = (context: RouteContext) => {
    const { org, userId } = member(context, "org.update");
    return { organizationId: org.id, userId };
  };

  route("GET", "subscription", "subscription", (context) => {
    const { org, userId } = member(context, "org.read");
    return { subscription: findLiveSubscription(db, { organizationId: org.id, userId }) ?? null };
  });
  route(
    "POST",
    "checkout",
    "checkout",
    (context) => {
      const target = owner(context);
      const input = validated(checkoutSessionSchema, context.body, "Invalid checkout parameters");
      const email = db.select({ email: user.email }).from(user).where(eq(user.id, target.userId)).get()?.email;
      return checkout(deps, target, email, input);
    },
    5,
  );
  route(
    "POST",
    "change-plan",
    "change-plan",
    (context) => {
      const target = owner(context);
      return changePlan(deps, target, validated(changePlanSchema, context.body, "newPlanId is required"));
    },
    3,
  );
  route("GET", "invoices", "invoices", (context) => ({
    invoices: listOrgInvoices(db, member(context, "org.read").org.id),
  }));
  route("POST", "cancel", "cancel", (context) => cancel(deps, owner(context)), 3);
  route("POST", "reactivate", "reactivate", (context) => reactivate(deps, owner(context)), 3);
  return app;
}
