import {
  getAllPlans,
  getBillingOverview,
  getFailedStripeWebhooks,
  listCoupons,
} from "#lib/server/billing/subscription-service.ts";
import { invoice } from "#lib/server/db/tables/index.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp, type RouteContext } from "#lib/server/http/define-route.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { routeSecurity, type RouteMethod } from "#lib/server/http/route-meta.server.ts";
import { validated } from "#lib/server/integrations/validated.server.ts";
import { desc } from "drizzle-orm";

import {
  addCoupon,
  addPlan,
  editCoupon,
  editPlan,
  refundInvoice,
  removeCoupon,
  removePlan,
  retryStripeEvent,
} from "./admin-service.server.ts";
import {
  createCouponSchema,
  createPlanSchema,
  refundSchema,
  updateCouponSchema,
  updatePlanSchema,
} from "./contract.ts";

type Handler = (context: RouteContext) => unknown;

const adminOf = ({ req }: RouteContext) => requirePrincipal(req).userId;
const idOf = ({ params }: RouteContext) => params["id"] ?? "";

export function mount(app: ApiApp, deps: Deps): ApiApp {
  const { db } = deps;
  const route = (method: RouteMethod, path: string, name: string, handler: Handler) => {
    const security = routeSecurity(method, { access: "admin" });
    const definition = { method, path: `/api/admin/billing${path}`, name: `billing.admin.${name}`, security };
    defineRoute(app, definition, async (context) => (await handler(context)) as Record<string, unknown>);
  };

  route("GET", "/plans", "plans", async () => ({ plans: await getAllPlans(db) }));
  route("POST", "/plans", "plans.create", async (context) => {
    const plan = await addPlan(deps, adminOf(context), validated(createPlanSchema, context.body));
    return Response.json({ plan }, { status: 201 });
  });
  route("PATCH", "/plans/:id", "plans.update", async (context) => ({
    plan: await editPlan(deps, adminOf(context), idOf(context), validated(updatePlanSchema, context.body)),
  }));
  route("DELETE", "/plans/:id", "plans.delete", (context) => removePlan(deps, adminOf(context), idOf(context)));
  route("GET", "/overview", "overview", () => getBillingOverview(db));
  route("GET", "/invoices", "invoices", async ({ query }) => {
    const { limit, page, offset } = parsePagination({ limit: query["limit"] ?? null, page: query["page"] ?? null });
    const invoices = await db.select().from(invoice).orderBy(desc(invoice.createdAt)).limit(limit).offset(offset);
    return { invoices, limit, page };
  });
  route("POST", "/refund", "refund", (context) =>
    refundInvoice(deps, adminOf(context), validated(refundSchema, context.body)),
  );
  route("GET", "/coupons", "coupons", async () => ({ coupons: await listCoupons(db) }));
  route("POST", "/coupons", "coupons.create", async (context) => {
    const coupon = await addCoupon(deps, adminOf(context), validated(createCouponSchema, context.body));
    return Response.json({ coupon }, { status: 201 });
  });
  route("PATCH", "/coupons/:id", "coupons.update", async (context) => ({
    coupon: await editCoupon(deps, adminOf(context), idOf(context), validated(updateCouponSchema, context.body)),
  }));
  route("DELETE", "/coupons/:id", "coupons.delete", (context) => removeCoupon(deps, adminOf(context), idOf(context)));
  route("GET", "/stripe-events", "stripe-events", async () => ({ events: await getFailedStripeWebhooks(db) }));
  route("POST", "/stripe-events/:id/retry", "stripe-events.retry", (context) =>
    retryStripeEvent(deps, adminOf(context), idOf(context)),
  );
  return app;
}
