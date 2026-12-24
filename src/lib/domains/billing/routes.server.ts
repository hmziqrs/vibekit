import {
  findLiveSubscription,
  getActivePlans,
  validateCouponForRedemption,
} from "#lib/server/billing/subscription-service.ts";
import { user } from "#lib/server/db/tables/index.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp, type RouteContext } from "#lib/server/http/define-route.server.ts";
import { errorResponse } from "#lib/server/http/errors.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity, type RouteMethod } from "#lib/server/http/route-meta.server.ts";
import { validated } from "#lib/server/integrations/validated.server.ts";
import { eq } from "drizzle-orm";

import { requireOrg } from "#lib/domains/orgs/service.server.ts";

import {
  changePlanSchema,
  checkoutSessionSchema,
  paymentMethodIdSchema,
  portalSessionSchema,
  recordUsageSchema,
  redeemCouponSchema,
} from "./contract.ts";
import {
  addUsage,
  cancel,
  changePlan,
  checkout,
  detachPaymentMethod,
  listPaymentMethods,
  listUserInvoices,
  openPortal,
  reactivate,
  redeem,
  setDefaultPaymentMethod,
  usageSummary,
} from "./service.server.ts";

type Handler = (context: RouteContext) => unknown;
type Limit = [name: string, limit: number];
type Register = (method: RouteMethod, path: string, name: string, handler: Handler, limit?: Limit) => void;

const userIdOf = ({ req }: RouteContext) => requirePrincipal(req).userId;
const ownerOf = (context: RouteContext) => ({ organizationId: null, userId: userIdOf(context) });

function offsetOf(value: string | undefined): number {
  return Math.max(Number(value) || 0, 0);
}

function mountPaymentMethods(route: Register, deps: Deps): void {
  const { db } = deps;
  route("GET", "/payment-methods", "payment-methods", (context) => ({
    paymentMethods: listPaymentMethods(db, userIdOf(context)),
  }));
  const methodId = (context: RouteContext) =>
    validated(paymentMethodIdSchema, context.body, "paymentMethodId required").paymentMethodId;
  route(
    "POST",
    "/payment-methods/detach",
    "payment-methods.detach",
    (context) => detachPaymentMethod(deps, userIdOf(context), methodId(context)),
    ["billing-pm", 5],
  );
  route(
    "POST",
    "/payment-methods/set-default",
    "payment-methods.set-default",
    (context) => setDefaultPaymentMethod(deps, userIdOf(context), methodId(context)),
    ["billing-pm", 5],
  );
}

function mountCoupons(route: Register, db: Deps["db"]): void {
  route(
    "POST",
    "/coupons/redeem",
    "coupons.redeem",
    (context) => redeem(db, userIdOf(context), validated(redeemCouponSchema, context.body).code),
    ["coupon-redeem", 5],
  );
  route("GET", "/coupons/:code", "coupons.lookup", async ({ params }) => {
    const validation = await validateCouponForRedemption(db, params["code"] ?? "");
    if (!validation.valid) return errorResponse(404, "not_found", validation.error);
    const { code, duration, name, percentOff } = validation.coupon;
    return { coupon: { code, duration, name, percentOff }, valid: true };
  });
}

export function mount(app: ApiApp, deps: Deps): ApiApp {
  const { db } = deps;
  const route = (method: RouteMethod, path: string, name: string, handler: Handler, limit?: Limit) => {
    const security = routeSecurity(method, {
      access: "session-or-key",
      rateLimit: limit ? rateLimitRule(...limit) : null,
    });
    const definition = { method, path: `/api/billing${path}`, name: `billing.${name}`, security };
    defineRoute(app, definition, async (context) => (await handler(context)) as Record<string, unknown>);
  };
  const emailOf = (context: RouteContext) =>
    db
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, userIdOf(context)))
      .get()?.email;

  route("GET", "/plans", "plans", async () => ({ plans: await getActivePlans(db) }));
  route("GET", "/subscription", "subscription", (context) => ({
    subscription: findLiveSubscription(db, ownerOf(context)) ?? null,
  }));
  route(
    "POST",
    "/checkout",
    "checkout",
    (context) => {
      const input = validated(checkoutSessionSchema, context.body, "Invalid checkout parameters");
      const userId = userIdOf(context);
      const organizationId = input.organizationId ?? null;
      if (organizationId) requireOrg(db, { userId, orgId: organizationId }, "org.update");
      return checkout(deps, { organizationId, userId }, emailOf(context), input);
    },
    ["billing-checkout", 5],
  );
  route(
    "POST",
    "/portal",
    "portal",
    (context) =>
      openPortal(
        deps,
        userIdOf(context),
        () => validated(portalSessionSchema, context.body, "returnUrl is required").returnUrl,
      ),
    ["billing-portal", 5],
  );
  route(
    "POST",
    "/change-plan",
    "change-plan",
    (context) =>
      changePlan(deps, ownerOf(context), validated(changePlanSchema, context.body, "Invalid plan change parameters")),
    ["billing-change", 3],
  );
  route("POST", "/cancel", "cancel", (context) => cancel(deps, ownerOf(context)), ["billing-cancel", 3]);
  route("POST", "/reactivate", "reactivate", (context) => reactivate(deps, ownerOf(context)), [
    "billing-reactivate",
    3,
  ]);
  route("GET", "/invoices", "invoices", (context) => {
    const { limit } = parsePagination({ limit: context.query["limit"] ?? null });
    return listUserInvoices(db, userIdOf(context), { limit, offset: offsetOf(context.query["offset"]) });
  });
  route("GET", "/usage", "usage", async (context) => ({ usage: await usageSummary(db, userIdOf(context)) }));
  route(
    "POST",
    "/usage",
    "usage-record",
    (context) => addUsage(db, userIdOf(context), validated(recordUsageSchema, context.body)),
    ["usage-record", 30],
  );
  mountPaymentMethods(route, deps);
  mountCoupons(route, db);
  return app;
}
