import { and, desc, eq } from "drizzle-orm";
import type { z } from "zod/v4";

import { writeAuditLog } from "#lib/server/audit.ts";
import {
  cancelStripeSubscription,
  createBillingPortalSession,
  createCheckoutSession,
  getStripeClient,
  reactivateStripeSubscription,
  resolveRedirectUrl,
  StripeApiError,
} from "./stripe.server.ts";
import {
  cancelSubscription,
  changeSubscriptionPlan,
  endLapsedSubscriptions,
  findBillingCustomer,
  findLiveSubscription,
  findPendingCancellation,
  getOrgSubscription,
  getPlanById,
  getUserSubscription,
  insertUsage,
  reactivateSubscription,
  redeemCoupon,
  usageLimitOf,
  type SubscriptionOwner,
} from "./subscriptions.server.ts";
import { transact, type Db } from "#lib/server/db/client.server.ts";
import { dbCount } from "#lib/server/db/helpers.server.ts";
import {
  invoice,
  paymentMethod,
  subscription,
  subscriptionEvent,
  type subscriptionPlan,
} from "#lib/server/db/tables/index.ts";
import type { Env } from "#lib/server/env.server.ts";
import { BadRequestError, ConflictError, NotFoundError } from "#lib/server/errors.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { createLogger } from "#lib/server/logger.ts";
import { uuid } from "#lib/server/uuid.ts";

import { rememberCheckout, retirePreviousCheckout, unusedStripeCoupon } from "./checkout-session.server.ts";
import type { changePlanSchema, checkoutSessionSchema, recordUsageSchema } from "./contract.ts";

export { blocksOrganizationRemoval } from "./subscriptions.server.ts";

const logger = createLogger("billing");
const DAY_MS = 86_400_000;
const METRICS = ["api_calls", "storage"] as const;

export interface Billing {
  db: Db;
  env: Pick<Env, "origin" | "STRIPE_SECRET_KEY">;
}

export function requireStripe({ env }: Pick<Billing, "env">) {
  const stripe = getStripeClient(env.STRIPE_SECRET_KEY);
  if (!stripe) throw new ApiError(503, "unavailable", "Billing not configured");
  return stripe;
}

async function atStripe<T>(operation: string, call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof ConflictError) throw error;
    logger.error(`Stripe ${operation} error`, { error: error instanceof StripeApiError ? error.cause : error });
    throw new BadRequestError(`Failed to ${operation}`);
  }
}

export function auditBilling(
  db: Db,
  userId: string,
  action: string,
  entityId: string,
  metadata?: Record<string, unknown>,
) {
  const entityType = action.split(".")[1] ?? "billing";
  return writeAuditLog(db, { action, entityId, entityType, metadata, userId });
}

function redirectOrThrow(url: string, origin: string, field: string): string {
  const resolved = resolveRedirectUrl(url, origin);
  if (!resolved) throw new BadRequestError(`${field} must be a relative path`);
  return resolved;
}

function grantFreePlan(db: Db, owner: SubscriptionOwner, plan: typeof subscriptionPlan.$inferSelect) {
  return transact(db, (tx) => {
    endLapsedSubscriptions(tx, owner);
    if (findLiveSubscription(tx, owner)) throw duplicateSubscription(owner);
    const id = uuid();
    const days = plan.interval === "year" ? 365 : 30;
    const trialEnd = plan.trialDays > 0 ? new Date(Date.now() + plan.trialDays * DAY_MS) : null;
    tx.insert(subscription)
      .values({
        currentPeriodEnd: new Date(Date.now() + days * DAY_MS),
        currentPeriodStart: new Date(),
        id,
        organizationId: owner.organizationId,
        planId: plan.id,
        status: trialEnd ? "trialing" : "active",
        trialEnd,
        userId: owner.userId,
      })
      .run();
    tx.insert(subscriptionEvent).values({ id: uuid(), subscriptionId: id, toPlanId: plan.id, type: "created" }).run();
    return tx.select().from(subscription).where(eq(subscription.id, id)).get();
  });
}

function duplicateSubscription(owner: SubscriptionOwner) {
  return new ConflictError(
    owner.organizationId
      ? "Organization already has an active subscription"
      : "You already have an active subscription",
  );
}

export async function checkout(
  billing: Billing,
  owner: SubscriptionOwner,
  email: string | undefined,
  input: z.infer<typeof checkoutSessionSchema>,
) {
  const { db, env } = billing;
  const successUrl = redirectOrThrow(input.successUrl, env.origin, "successUrl");
  const cancelUrl = redirectOrThrow(input.cancelUrl, env.origin, "cancelUrl");
  const plan = await getPlanById(db, input.planId);
  if (!plan) throw new NotFoundError();
  if (!plan.isActive) throw new BadRequestError("This plan is no longer available");

  const paid = plan.priceInCents > 0;
  const live = findLiveSubscription(db, owner);
  if (live && (live.stripeSubscriptionId || !paid)) throw duplicateSubscription(owner);
  if (paid) {
    requireStripe(billing);
    if (!plan.stripePriceId) {
      throw new ApiError(503, "billing.plan_unavailable", "This plan cannot be bought yet");
    }
  }

  const stripe = getStripeClient(env.STRIPE_SECRET_KEY);
  const priceId = plan.stripePriceId;
  if (stripe && priceId) {
    const { organizationId, userId } = owner;
    const ownerKey = organizationId ? `org:${organizationId}` : `user:${userId}`;
    const retired = await atStripe("create checkout session", () => retirePreviousCheckout(db, stripe, ownerKey));
    const couponId = unusedStripeCoupon(db, userId);
    const scope = organizationId ? `org-checkout-${organizationId}` : `checkout-${userId}`;
    const session = await atStripe("create checkout session", () =>
      createCheckoutSession(stripe, {
        automaticTax: (plan.taxRate ?? 0) > 0,
        cancelUrl,
        ...(couponId ? { couponId } : {}),
        customerEmail: email,
        idempotencyKey: [scope, plan.id, retired ?? "first", ...(couponId ? [couponId] : [])].join("-"),
        ...(organizationId ? { metadata: { organizationId } } : {}),
        planId: plan.id,
        priceId,
        successUrl,
        trialDays: plan.trialDays,
        userId,
      }),
    );
    const { sessionId } = session;
    await atStripe("create checkout session", () => rememberCheckout(db, stripe, { ownerKey, sessionId, retired }));
    await auditBilling(db, userId, "billing.checkout.start", plan.id, { organizationId });
    return { url: session.url };
  }

  const created = grantFreePlan(db, owner, plan);
  await auditBilling(db, owner.userId, "billing.subscription.create", created?.id ?? plan.id, { planId: plan.id });
  return { subscription: created ?? null };
}

export async function openPortal(billing: Billing, userId: string, readReturnUrl: () => string) {
  const stripe = requireStripe(billing);
  const customerId = findBillingCustomer(billing.db, userId);
  if (!customerId) throw new BadRequestError("No billing account found");
  const returnUrl = redirectOrThrow(readReturnUrl(), billing.env.origin, "returnUrl");
  return createBillingPortalSession(stripe, { customerId, returnUrl });
}

export async function changePlan(billing: Billing, owner: SubscriptionOwner, input: z.infer<typeof changePlanSchema>) {
  const { db } = billing;
  const sub = owner.organizationId
    ? await getOrgSubscription(db, owner.organizationId)
    : await getUserSubscription(db, owner.userId);
  if (!sub) throw new BadRequestError("No active subscription");
  const plan = await getPlanById(db, input.newPlanId);
  if (!plan) throw new NotFoundError();
  if (!plan.isActive) throw new BadRequestError("Plan is not available");
  if (sub.planId === plan.id) throw new BadRequestError("Already on this plan");

  const { stripeSubscriptionId } = sub;
  if (stripeSubscriptionId) {
    const stripe = requireStripe(billing);
    const price = plan.stripePriceId;
    if (!price) throw new ApiError(503, "billing.plan_unavailable", "This plan cannot be bought yet");
    await atStripe("update billing plan", async () => {
      const items = await stripe.subscriptionItems.list({ subscription: stripeSubscriptionId });
      const itemId = items.data[0]?.id;
      if (!itemId) throw new Error("The Stripe subscription has no item");
      await stripe.subscriptions.update(stripeSubscriptionId, {
        items: [{ id: itemId, price }],
        proration_behavior: "create_prorations",
      });
    });
  } else if (plan.priceInCents > 0) {
    requireStripe(billing);
    throw new ApiError(409, "billing.checkout_required", "Use checkout to move to a paid plan");
  }

  const { prorationAmountInCents } = await changeSubscriptionPlan(db, sub.id, plan.id);
  await auditBilling(db, owner.userId, "billing.subscription.change", sub.id, { planId: plan.id });
  return { prorationAmountInCents, success: true };
}

export async function cancel(billing: Billing, owner: SubscriptionOwner) {
  const { db } = billing;
  const sub = findLiveSubscription(db, owner);
  if (!sub) {
    throw new BadRequestError(
      owner.organizationId ? "No active subscription for this organization" : "No active subscription",
    );
  }
  if (sub.stripeSubscriptionId) {
    const stripe = requireStripe(billing);
    const id = sub.stripeSubscriptionId;
    await atStripe("cancel subscription", () => cancelStripeSubscription(stripe, id));
  }
  await cancelSubscription(db, sub.id);
  await auditBilling(db, owner.userId, "billing.subscription.cancel", sub.id);
  return { success: true };
}

export async function reactivate(billing: Billing, owner: SubscriptionOwner) {
  const { db } = billing;
  const sub = findPendingCancellation(db, owner);
  if (!sub) {
    throw new BadRequestError(
      owner.organizationId ? "No canceled subscription found for this organization" : "No canceled subscription found",
    );
  }
  if (sub.stripeSubscriptionId) {
    const stripe = requireStripe(billing);
    const id = sub.stripeSubscriptionId;
    await atStripe("reactivate subscription", () => reactivateStripeSubscription(stripe, id));
  }
  await reactivateSubscription(db, sub.id);
  await auditBilling(db, owner.userId, "billing.subscription.reactivate", sub.id);
  return { success: true };
}

export async function listUserInvoices(db: Db, userId: string, window: { limit: number; offset: number }) {
  const [invoices, total] = await Promise.all([
    db
      .select({
        amountInCents: invoice.amountInCents,
        createdAt: invoice.createdAt,
        currency: invoice.currency,
        dueDate: invoice.dueDate,
        id: invoice.id,
        paidAt: invoice.paidAt,
        pdfUrl: invoice.pdfUrl,
        status: invoice.status,
        taxAmountInCents: invoice.taxAmountInCents,
      })
      .from(invoice)
      .where(eq(invoice.userId, userId))
      .orderBy(desc(invoice.createdAt))
      .limit(window.limit)
      .offset(window.offset),
    dbCount(db, invoice, eq(invoice.userId, userId)),
  ]);
  return { invoices, ...window, total };
}

export function listOrgInvoices(db: Db, organizationId: string) {
  return db
    .select()
    .from(invoice)
    .where(eq(invoice.organizationId, organizationId))
    .orderBy(desc(invoice.createdAt))
    .all();
}

export async function usageSummary(db: Db, userId: string) {
  const sub = await getUserSubscription(db, userId);
  if (!sub) throw new BadRequestError("No active subscription");
  return METRICS.map((metricType) => {
    const result = usageLimitOf(db, sub, {
      metricType,
      periodEnd: sub.currentPeriodEnd,
      periodStart: sub.currentPeriodStart,
    });
    return {
      current: result.current,
      exceeded: result.exceeded,
      limit: result.limit,
      metricType,
      overage: {
        costInCents: result.overageCostInCents,
        rateInCents: result.overageRateInCents,
        units: result.overageUnits,
      },
    };
  });
}

export async function addUsage(db: Db, userId: string, input: z.infer<typeof recordUsageSchema>) {
  const sub = await getUserSubscription(db, userId);
  if (!sub) throw new BadRequestError("No active subscription");
  const period = {
    metricType: input.metricType,
    periodEnd: sub.currentPeriodEnd,
    periodStart: sub.currentPeriodStart,
  };
  return transact(db, (tx) => {
    const before = usageLimitOf(tx, sub, period);
    const { current, limit, overageRateInCents: rateInCents } = before;
    if (limit !== null && current + input.quantity > limit && rateInCents === 0) {
      throw new BadRequestError(`Usage limit exceeded for ${input.metricType}: ${current}/${limit}`);
    }
    insertUsage(tx, { ...period, quantity: input.quantity, subscriptionId: sub.id });
    const after = usageLimitOf(tx, sub, period).current;
    const units = limit !== null && after > limit ? after - limit : 0;
    return {
      overage: { costInCents: units * rateInCents, rateInCents, units },
      remaining: limit === null ? null : Math.max(0, limit - after),
      success: true,
    };
  });
}

export function listPaymentMethods(db: Db, userId: string) {
  return db
    .select({
      brand: paymentMethod.brand,
      expiryMonth: paymentMethod.expiryMonth,
      expiryYear: paymentMethod.expiryYear,
      id: paymentMethod.id,
      isDefault: paymentMethod.isDefault,
      last4: paymentMethod.last4,
      stripePaymentMethodId: paymentMethod.stripePaymentMethodId,
      type: paymentMethod.type,
    })
    .from(paymentMethod)
    .where(eq(paymentMethod.userId, userId))
    .orderBy(desc(paymentMethod.isDefault), desc(paymentMethod.createdAt))
    .all();
}

function ownPaymentMethod(db: Db, userId: string, id: string) {
  const method = db
    .select()
    .from(paymentMethod)
    .where(and(eq(paymentMethod.id, id), eq(paymentMethod.userId, userId)))
    .get();
  if (!method) throw new NotFoundError("Payment method not found");
  return method;
}

export async function detachPaymentMethod(billing: Billing, userId: string, id: string) {
  const method = ownPaymentMethod(billing.db, userId, id);
  const stripe = requireStripe(billing);
  await atStripe("detach payment method", () => stripe.paymentMethods.detach(method.stripePaymentMethodId));
  billing.db.delete(paymentMethod).where(eq(paymentMethod.id, method.id)).run();
  await auditBilling(billing.db, userId, "billing.payment_method.detach", method.id);
  return { success: true };
}

export async function setDefaultPaymentMethod(billing: Billing, userId: string, id: string) {
  const { db } = billing;
  const method = ownPaymentMethod(db, userId, id);
  const customerId = findBillingCustomer(db, userId);
  if (customerId) {
    const stripe = requireStripe(billing);
    await atStripe("set the default payment method", () =>
      stripe.customers.update(customerId, {
        invoice_settings: { default_payment_method: method.stripePaymentMethodId },
      }),
    );
  }
  transact(db, (tx) => {
    tx.update(paymentMethod)
      .set({ isDefault: false })
      .where(and(eq(paymentMethod.userId, userId), eq(paymentMethod.isDefault, true)))
      .run();
    tx.update(paymentMethod).set({ isDefault: true }).where(eq(paymentMethod.id, method.id)).run();
  });
  await auditBilling(db, userId, "billing.payment_method.default", method.id);
  return { success: true };
}

export async function redeem(db: Db, userId: string, code: string) {
  const result = await redeemCoupon(db, code, userId);
  if (!result.redeemed) throw new BadRequestError(result.error);
  await auditBilling(db, userId, "billing.coupon.redeem", result.coupon?.id ?? code);
  return { coupon: result.coupon, redeemed: true };
}
