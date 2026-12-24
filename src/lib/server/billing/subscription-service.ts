import {
  coupon,
  couponRedemption,
  subscription,
  subscriptionEvent,
  subscriptionPlan,
  stripeWebhookEvent,
  usageRecord,
} from "#lib/server/db/tables/index.ts";
import { createLogger } from "#lib/server/logger.ts";
import { uuid } from "#lib/server/uuid.ts";
import { and, desc, eq, gt, gte, isNotNull, isNull, lte, ne, or, sql } from "drizzle-orm";
import { transact, type Db, type Transaction } from "#lib/server/db/client.server.ts";

import { getStripeClient, reportMeteredUsage } from "./stripe.ts";

const logger = createLogger("billing");

type MetricType = "api_calls" | "requests" | "seats" | "storage";

type SubStatus = "active" | "canceled" | "past_due" | "incomplete" | "trialing" | "paused";

const VALID_TRANSITIONS: Record<SubStatus, SubStatus[]> = {
  active: ["canceled", "past_due", "paused"],
  canceled: ["active"],
  incomplete: ["active", "canceled"],
  past_due: ["active", "canceled"],
  paused: ["active", "canceled"],
  trialing: ["active", "canceled", "past_due"],
};

export function isValidTransition(from: SubStatus, to: SubStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export async function getActivePlans(db: Db) {
  return db
    .select()
    .from(subscriptionPlan)
    .where(eq(subscriptionPlan.isActive, true))
    .orderBy(subscriptionPlan.sortOrder);
}

export async function getAllPlans(db: Db) {
  return db.select().from(subscriptionPlan).orderBy(subscriptionPlan.sortOrder);
}

export function getPlanBySlug(db: Db, slug: string) {
  return Promise.resolve(db.select().from(subscriptionPlan).where(eq(subscriptionPlan.slug, slug)).get());
}

export function getPlanById(db: Db, planId: string) {
  return Promise.resolve(db.select().from(subscriptionPlan).where(eq(subscriptionPlan.id, planId)).get());
}

export async function createPlan(
  db: Db,
  input: {
    currency?: string;
    description?: string;
    features?: string[];
    interval: "month" | "year";
    isActive?: boolean;
    name: string;
    priceInCents: number;
    slug: string;
    sortOrder?: number;
    stripePriceId?: string;
    taxInclusive?: boolean;
    taxRate?: number;
    trialDays?: number;
  },
) {
  const id = uuid();
  await db.insert(subscriptionPlan).values({
    currency: input.currency ?? "usd",
    description: input.description ?? null,
    features: input.features ? JSON.stringify(input.features) : null,
    id,
    interval: input.interval,
    isActive: input.isActive ?? true,
    name: input.name,
    priceInCents: input.priceInCents,
    slug: input.slug,
    sortOrder: input.sortOrder ?? 0,
    stripePriceId: input.stripePriceId ?? null,
    taxInclusive: input.taxInclusive ?? false,
    taxRate: input.taxRate ?? null,
    trialDays: input.trialDays ?? 0,
  });
  return getPlanById(db, id);
}

export async function updatePlan(db: Db, planId: string, input: Record<string, unknown>) {
  const updates: Record<string, unknown> = {};
  if (input.name !== undefined) updates.name = input.name;
  if (input.description !== undefined) updates.description = input.description;
  if (input.priceInCents !== undefined) updates.priceInCents = input.priceInCents;
  if (input.interval !== undefined) updates.interval = input.interval;
  if (input.trialDays !== undefined) updates.trialDays = input.trialDays;
  if (input.features !== undefined) {
    updates.features = Array.isArray(input.features) ? JSON.stringify(input.features) : null;
  }
  if (input.isActive !== undefined) updates.isActive = input.isActive;
  if (input.sortOrder !== undefined) updates.sortOrder = input.sortOrder;
  if (input.stripePriceId !== undefined) updates.stripePriceId = input.stripePriceId;
  if (input.currency !== undefined) updates.currency = input.currency;
  if (input.taxRate !== undefined) updates.taxRate = input.taxRate;
  if (input.taxInclusive !== undefined) updates.taxInclusive = input.taxInclusive;

  await db.update(subscriptionPlan).set(updates).where(eq(subscriptionPlan.id, planId));
  return getPlanById(db, planId);
}

export async function deactivatePlan(db: Db, planId: string) {
  await db.update(subscriptionPlan).set({ isActive: false }).where(eq(subscriptionPlan.id, planId));
}

export function getUserSubscription(db: Db, userId: string) {
  return currentSubscription(db, and(eq(subscription.userId, userId), isNull(subscription.organizationId)));
}

export function getOrgSubscription(db: Db, orgId: string) {
  return currentSubscription(db, eq(subscription.organizationId, orgId));
}

export type Subscription = typeof subscription.$inferSelect;

export interface SubscriptionOwner {
  organizationId: string | null;
  userId: string;
}

function ownedBy({ organizationId, userId }: SubscriptionOwner) {
  return organizationId
    ? eq(subscription.organizationId, organizationId)
    : and(eq(subscription.userId, userId), isNull(subscription.organizationId));
}

const stillPaidFor = () => or(isNull(subscription.canceledAt), gt(subscription.currentPeriodEnd, new Date()));

function currentSubscription(db: Db, scope: ReturnType<typeof ownedBy>) {
  return Promise.resolve(
    db
      .select()
      .from(subscription)
      .where(and(scope, sql`${subscription.status} IN ('active', 'trialing')`, stillPaidFor()))
      .orderBy(desc(subscription.createdAt))
      .limit(1)
      .get(),
  );
}

export function findLiveSubscription(db: Db | Transaction, owner: SubscriptionOwner) {
  return db
    .select()
    .from(subscription)
    .where(
      and(ownedBy(owner), sql`${subscription.status} IN ('active', 'trialing', 'past_due', 'paused')`, stillPaidFor()),
    )
    .orderBy(desc(subscription.createdAt))
    .limit(1)
    .get();
}

export function findPendingCancellation(db: Db, owner: SubscriptionOwner) {
  return db
    .select()
    .from(subscription)
    .where(
      and(
        ownedBy(owner),
        ne(subscription.status, "canceled"),
        isNotNull(subscription.canceledAt),
        gt(subscription.currentPeriodEnd, new Date()),
      ),
    )
    .orderBy(desc(subscription.createdAt))
    .limit(1)
    .get();
}

export function findBillingCustomer(db: Db, userId: string): string | null {
  const row = db
    .select({ stripeCustomerId: subscription.stripeCustomerId })
    .from(subscription)
    .where(
      and(
        eq(subscription.userId, userId),
        isNull(subscription.organizationId),
        isNotNull(subscription.stripeCustomerId),
      ),
    )
    .orderBy(desc(subscription.createdAt))
    .limit(1)
    .get();
  return row?.stripeCustomerId ?? null;
}

const lapsed = () =>
  and(
    ne(subscription.status, "canceled"),
    isNotNull(subscription.canceledAt),
    lte(subscription.currentPeriodEnd, new Date()),
  );

const endedAtPeriodEnd = () => ({ canceledAt: sql`${subscription.currentPeriodEnd}`, status: "canceled" as const });

export function endLapsedSubscriptions(db: Db | Transaction, owner: SubscriptionOwner): void {
  db.update(subscription)
    .set(endedAtPeriodEnd())
    .where(and(ownedBy(owner), lapsed()))
    .run();
}

export function endLapsedUnbilledSubscriptions(db: Db | Transaction): void {
  db.update(subscription)
    .set(endedAtPeriodEnd())
    .where(and(isNull(subscription.stripeSubscriptionId), lapsed()))
    .run();
}

export const blocksOrganizationRemoval = () =>
  or(
    and(isNotNull(subscription.stripeSubscriptionId), ne(subscription.status, "canceled")),
    and(
      isNull(subscription.stripeSubscriptionId),
      isNull(subscription.canceledAt),
      sql`${subscription.status} IN ('active', 'trialing')`,
    ),
  );

export async function createSubscription(
  db: Db,
  input: {
    currentPeriodEnd: Date;
    currentPeriodStart: Date;
    organizationId?: string;
    planId: string;
    stripeCustomerId?: string;
    stripePriceId?: string;
    stripeSubscriptionId?: string;
    trialEnd?: Date;
    userId?: string;
  },
) {
  const id = uuid();
  const status = input.trialEnd ? "trialing" : "active";

  await db.insert(subscription).values({
    canceledAt: null,
    currentPeriodEnd: input.currentPeriodEnd,
    currentPeriodStart: input.currentPeriodStart,
    id,
    metadata: null,
    organizationId: input.organizationId ?? null,
    planId: input.planId,
    status,
    stripeCustomerId: input.stripeCustomerId ?? null,
    stripePriceId: input.stripePriceId ?? null,
    stripeSubscriptionId: input.stripeSubscriptionId ?? null,
    trialEnd: input.trialEnd ?? null,
    userId: input.userId ?? null,
  });

  await logSubscriptionEvent(db, {
    subscriptionId: id,
    toPlanId: input.planId,
    type: "created",
  });

  return getSubscriptionById(db, id);
}

export function getSubscriptionById(db: Db, subId: string) {
  return Promise.resolve(db.select().from(subscription).where(eq(subscription.id, subId)).get());
}

export async function updateSubscriptionStatus(db: Db, subId: string, status: string) {
  await db
    .update(subscription)
    .set({
      status: status as "active" | "canceled" | "incomplete" | "past_due" | "paused" | "trialing",
    })
    .where(eq(subscription.id, subId));
}

export async function cancelSubscription(db: Db, subId: string) {
  const sub = await getSubscriptionById(db, subId);
  if (!sub) throw new Error("Subscription not found");
  if (!isValidTransition(sub.status, "canceled")) {
    throw new Error(`Cannot cancel subscription in '${sub.status}' state`);
  }

  await db
    .update(subscription)
    .set({ canceledAt: sub.canceledAt ?? new Date() })
    .where(eq(subscription.id, subId));

  await logSubscriptionEvent(db, {
    subscriptionId: subId,
    type: "canceled",
  });
}

export async function reactivateSubscription(db: Db, subId: string) {
  const sub = await getSubscriptionById(db, subId);
  if (!sub) throw new Error("Subscription not found");
  if (sub.status === "canceled" || !sub.canceledAt) {
    throw new Error("Subscription has no pending cancellation");
  }

  await db.update(subscription).set({ canceledAt: null }).where(eq(subscription.id, subId));

  await logSubscriptionEvent(db, {
    subscriptionId: subId,
    type: "renewed",
  });
}

export async function changeSubscriptionPlan(
  db: Db,
  subId: string,
  newPlanId: string,
): Promise<{ prorationAmountInCents: number }> {
  const sub = await getSubscriptionById(db, subId);
  if (!sub) throw new Error("Subscription not found");

  const oldPlanId = sub.planId;
  const oldPlan = await getPlanById(db, oldPlanId);
  const newPlan = await getPlanById(db, newPlanId);
  if (!newPlan) throw new Error("New plan not found");

  const eventType = oldPlan && newPlan.priceInCents > oldPlan.priceInCents ? "upgraded" : "downgraded";

  const prorationAmountInCents =
    oldPlan && sub.currentPeriodStart && sub.currentPeriodEnd
      ? calculateProration({
          currentPeriodEnd: sub.currentPeriodEnd,
          currentPeriodStart: sub.currentPeriodStart,
          newPlanPriceInCents: newPlan.priceInCents,
          oldPlanPriceInCents: oldPlan.priceInCents,
        })
      : newPlan.priceInCents;

  await db.update(subscription).set({ planId: newPlanId }).where(eq(subscription.id, subId));

  await logSubscriptionEvent(db, {
    fromPlanId: oldPlanId,
    metadata: { prorationAmountInCents },
    subscriptionId: subId,
    toPlanId: newPlanId,
    type: eventType,
  });

  return { prorationAmountInCents };
}

async function logSubscriptionEvent(
  db: Db,
  input: {
    fromPlanId?: string;
    metadata?: Record<string, unknown>;
    subscriptionId: string;
    toPlanId?: string;
    type: string;
  },
) {
  await db.insert(subscriptionEvent).values({
    fromPlanId: input.fromPlanId ?? null,
    id: uuid(),
    metadata: input.metadata ? JSON.stringify(input.metadata) : null,
    subscriptionId: input.subscriptionId,
    toPlanId: input.toPlanId ?? null,
    type: input.type as
      | "created"
      | "upgraded"
      | "downgraded"
      | "canceled"
      | "renewed"
      | "trial_started"
      | "trial_ended"
      | "past_due"
      | "payment_failed",
  });
}

export async function recordUsage(
  db: Db,
  input: {
    metricType: "api_calls" | "requests" | "seats" | "storage";
    periodEnd: Date;
    periodStart: Date;
    quantity: number;
    stripeSubscriptionItemId?: string;
    subscriptionId: string;
  },
) {
  insertUsage(db, input);

  if (input.stripeSubscriptionItemId) {
    const [sub] = await db.select().from(subscription).where(eq(subscription.id, input.subscriptionId));
    if (sub?.stripePriceId) {
      const stripe = getStripeClient(process.env.STRIPE_SECRET_KEY);
      if (stripe) {
        await reportMeteredUsage(stripe, {
          quantity: input.quantity,
          stripeSubscriptionItemId: input.stripeSubscriptionItemId,
          timestamp: Math.floor(input.periodStart.getTime() / 1000),
        }).catch((error: unknown) => {
          logger.error("Failed to report metered usage to Stripe", { error });
        });
      }
    }
  }
}

export function insertUsage(
  db: Db | Transaction,
  input: {
    metricType: MetricType;
    periodEnd: Date;
    periodStart: Date;
    quantity: number;
    subscriptionId: string;
  },
): void {
  db.insert(usageRecord)
    .values({
      id: uuid(),
      metricType: input.metricType,
      periodEnd: input.periodEnd,
      periodStart: input.periodStart,
      quantity: input.quantity,
      subscriptionId: input.subscriptionId,
    })
    .run();
}

export async function getUsageForPeriod(db: Db, subId: string, periodStart: Date, periodEnd: Date) {
  return db
    .select()
    .from(usageRecord)
    .where(
      and(
        eq(usageRecord.subscriptionId, subId),
        gte(usageRecord.periodStart, periodStart),
        lte(usageRecord.periodEnd, periodEnd),
      ),
    );
}

const DEFAULT_PLAN_LIMITS: Record<string, Record<string, number>> = {
  pro: { api_calls: 50_000, storage: 10_000 },
  starter: { api_calls: 1000, storage: 100 },
};

const DEFAULT_OVERAGE_PRICING: Record<string, Record<string, number>> = {
  pro: { api_calls: 0, storage: 0 },
  starter: { api_calls: 0, storage: 0 },
};

interface PlanFeatures {
  limits?: Record<string, number>;
  overagePricing?: Record<string, number>;
}

function parsePlanFeatures(planSlug: string, featuresJson: string | null): PlanFeatures {
  if (featuresJson) {
    try {
      const parsed = JSON.parse(featuresJson);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return {
          limits: (parsed as Record<string, unknown>).limits as Record<string, number> | undefined,
          overagePricing: (parsed as Record<string, unknown>).overagePricing as Record<string, number> | undefined,
        };
      }
    } catch {
      return {};
    }
  }
  return {};
}

function parsePlanLimits(planSlug: string, featuresJson: string | null): Record<string, number> {
  const features = parsePlanFeatures(planSlug, featuresJson);
  return features.limits ?? DEFAULT_PLAN_LIMITS[planSlug] ?? {};
}

function parseOveragePricing(planSlug: string, featuresJson: string | null): Record<string, number> {
  const features = parsePlanFeatures(planSlug, featuresJson);
  return features.overagePricing ?? DEFAULT_OVERAGE_PRICING[planSlug] ?? {};
}

export interface UsageLimitResult {
  current: number;
  exceeded: boolean;
  limit: number | null;
  overageCostInCents: number;
  overageRateInCents: number;
  overageUnits: number;
}

const NO_LIMIT: UsageLimitResult = {
  current: 0,
  exceeded: false,
  limit: null,
  overageCostInCents: 0,
  overageRateInCents: 0,
  overageUnits: 0,
};

export function usageLimitOf(
  db: Db | Transaction,
  sub: { id: string; planId: string },
  input: { metricType: MetricType; periodEnd: Date; periodStart: Date },
): UsageLimitResult {
  const plan = db.select().from(subscriptionPlan).where(eq(subscriptionPlan.id, sub.planId)).get();
  if (!plan) {
    return NO_LIMIT;
  }

  const featuresJson = plan.features;
  const limits = parsePlanLimits(plan.slug, featuresJson);
  const metricLimit = limits[input.metricType];

  if (!metricLimit) {
    return NO_LIMIT;
  }

  const usage = db
    .select()
    .from(usageRecord)
    .where(
      and(
        eq(usageRecord.subscriptionId, sub.id),
        eq(usageRecord.metricType, input.metricType),
        gte(usageRecord.periodStart, input.periodStart),
        lte(usageRecord.periodEnd, input.periodEnd),
      ),
    )
    .all();
  const current = usage.reduce((sum, r) => sum + r.quantity, 0);
  const exceeded = current >= metricLimit;

  const overagePricing = parseOveragePricing(plan.slug, featuresJson);
  const overageRateInCents = overagePricing[input.metricType] ?? 0;
  const overageUnits = exceeded ? current - metricLimit : 0;
  const overageCostInCents = overageUnits * overageRateInCents;

  return {
    current,
    exceeded,
    limit: metricLimit,
    overageCostInCents,
    overageRateInCents,
    overageUnits,
  };
}

export async function checkUsageLimit(
  db: Db,
  input: {
    metricType: "api_calls" | "requests" | "seats" | "storage";
    periodEnd: Date;
    periodStart: Date;
    userId: string;
  },
): Promise<UsageLimitResult> {
  const sub = await getUserSubscription(db, input.userId);
  return sub ? usageLimitOf(db, sub, input) : NO_LIMIT;
}

export function getBillingOverview(db: Db) {
  const [activeSubs, totalSubs, planDistribution, mrrResult, netRevenue30d, churnedCount, trialCount] = [
    db.all<{ count: number }>(sql`SELECT count(*) as count FROM subscription WHERE status IN ('active', 'trialing')`),
    db.all<{ count: number }>(sql`SELECT count(*) as count FROM subscription`),
    db.all<{ count: number; planName: string }>(
      sql`SELECT count(*) as count, sp.name as planName FROM subscription s INNER JOIN subscription_plan sp ON s.plan_id = sp.id WHERE s.status IN ('active', 'trialing') GROUP BY sp.name`,
    ),
    db.all<{ mrr: number }>(
      sql`SELECT COALESCE(SUM(CASE WHEN sp.interval = 'year' THEN ROUND(sp.price_in_cents / 12.0) ELSE sp.price_in_cents END), 0) as mrr FROM subscription s INNER JOIN subscription_plan sp ON s.plan_id = sp.id WHERE s.status IN ('active', 'trialing')`,
    ),
    db.all<{ revenue: number }>(
      sql`SELECT COALESCE(SUM(amount_in_cents), 0) as revenue FROM invoice WHERE status = 'paid' AND paid_at >= unixepoch('now', '-30 days') * 1000`,
    ),
    db.all<{ count: number }>(
      sql`SELECT count(*) as count FROM subscription WHERE status = 'canceled' AND canceled_at >= unixepoch('now', '-30 days') * 1000`,
    ),
    db.all<{ count: number }>(sql`SELECT count(*) as count FROM subscription WHERE status = 'trialing'`),
  ] as const;

  const activeCount = activeSubs[0]?.count ?? 0;
  const mrr = mrrResult[0]?.mrr ?? 0;

  return Promise.resolve({
    activeSubscriptions: activeCount,
    arpu: activeCount > 0 ? Math.round(mrr / activeCount) : 0,
    arr: mrr * 12,
    churnedLast30Days: churnedCount[0]?.count ?? 0,
    mrr,
    netRevenue30d: netRevenue30d[0]?.revenue ?? 0,
    planDistribution: planDistribution.map((row) => ({
      count: row.count,
      planName: row.planName,
    })),
    totalSubscriptions: totalSubs[0]?.count ?? 0,
    trialSubscriptions: trialCount[0]?.count ?? 0,
  });
}

export function calculateProration(input: {
  currentPeriodEnd: Date;
  currentPeriodStart: Date;
  newPlanPriceInCents: number;
  oldPlanPriceInCents: number;
}): number {
  const now = Date.now();
  const periodStart = input.currentPeriodStart.getTime();
  const periodEnd = input.currentPeriodEnd.getTime();
  const totalMs = periodEnd - periodStart;
  const remainingMs = periodEnd - now;

  if (remainingMs <= 0 || totalMs <= 0) return input.newPlanPriceInCents;

  const remainingFraction = remainingMs / totalMs;
  const unusedCredit = Math.round(input.oldPlanPriceInCents * remainingFraction);
  return Math.max(0, input.newPlanPriceInCents - unusedCredit);
}

export async function getFailedStripeWebhooks(db: Db) {
  return db
    .select()
    .from(stripeWebhookEvent)
    .where(sql`${stripeWebhookEvent.status} IN ('failed', 'retrying')`)
    .orderBy(desc(stripeWebhookEvent.createdAt));
}

export function getStripeEvent(db: Db, eventId: string) {
  return Promise.resolve(db.select().from(stripeWebhookEvent).where(eq(stripeWebhookEvent.id, eventId)).get());
}

export function getCouponByCode(db: Db, code: string) {
  return Promise.resolve(db.select().from(coupon).where(eq(coupon.code, code.toUpperCase())).get());
}

export function getCouponById(db: Db, couponId: string) {
  return Promise.resolve(db.select().from(coupon).where(eq(coupon.id, couponId)).get());
}

export async function listCoupons(db: Db) {
  return db.select().from(coupon).orderBy(desc(coupon.createdAt));
}

export async function createCoupon(
  db: Db,
  input: {
    active?: boolean;
    code: string;
    currency?: string;
    duration?: "forever" | "once" | "repeating";
    durationInMonths?: number;
    maxRedemptions?: number;
    name: string;
    percentOff: number;
    redeemBy?: number;
    stripeCouponId?: string;
  },
) {
  const id = uuid();
  await db.insert(coupon).values({
    active: input.active ?? true,
    code: input.code.toUpperCase(),
    currency: input.currency ?? "usd",
    duration: input.duration ?? "once",
    durationInMonths: input.durationInMonths ?? null,
    id,
    maxRedemptions: input.maxRedemptions ?? null,
    name: input.name,
    percentOff: input.percentOff,
    redeemBy: input.redeemBy ? new Date(input.redeemBy) : null,
    stripeCouponId: input.stripeCouponId ?? null,
  });
  return getCouponById(db, id);
}

export async function updateCoupon(db: Db, couponId: string, input: { active?: boolean; name?: string }) {
  const updates: Record<string, unknown> = {};
  if (input.active !== undefined) updates.active = input.active;
  if (input.name !== undefined) updates.name = input.name;

  await db.update(coupon).set(updates).where(eq(coupon.id, couponId));
  return getCouponById(db, couponId);
}

type CouponValidation =
  | { valid: false; error: string; coupon?: undefined }
  | { valid: true; coupon: typeof coupon.$inferSelect; error?: undefined };

export async function validateCouponForRedemption(db: Db, code: string): Promise<CouponValidation> {
  const c = await getCouponByCode(db, code);
  if (!c) return { error: "Coupon not found", valid: false };
  if (!c.active) return { error: "Coupon is inactive", valid: false };
  if (!c.valid) return { error: "Coupon is no longer valid", valid: false };
  if (c.redeemBy && c.redeemBy.getTime() < Date.now()) {
    return { error: "Coupon has expired", valid: false };
  }
  if (c.maxRedemptions && c.timesRedeemed >= c.maxRedemptions) {
    return { error: "Coupon has reached max redemptions", valid: false };
  }

  return { coupon: c, valid: true };
}

export async function redeemCoupon(db: Db, code: string, userId: string) {
  const validation = await validateCouponForRedemption(db, code);
  if (!validation.valid) return { error: validation.error, redeemed: false };

  const c = validation.coupon;
  const refusal = transact(db, (tx) => {
    const claimed = tx
      .insert(couponRedemption)
      .values({ couponId: c.id, userId })
      .onConflictDoNothing()
      .returning({ userId: couponRedemption.userId })
      .all();
    if (claimed.length === 0) return "You have already redeemed this coupon";
    const counted = tx
      .update(coupon)
      .set({ timesRedeemed: sql`${coupon.timesRedeemed} + 1` })
      .where(
        and(
          eq(coupon.id, c.id),
          or(isNull(coupon.maxRedemptions), sql`${coupon.timesRedeemed} < ${coupon.maxRedemptions}`),
        ),
      )
      .returning({ id: coupon.id })
      .all();
    if (counted.length > 0) return null;
    tx.delete(couponRedemption)
      .where(and(eq(couponRedemption.couponId, c.id), eq(couponRedemption.userId, userId)))
      .run();
    return "Coupon has reached max redemptions";
  });

  if (refusal) return { error: refusal, redeemed: false };
  return { coupon: c, redeemed: true };
}

export function calculateTax(input: { amountInCents: number; taxInclusive: boolean; taxRate: number | null }): {
  taxAmountInCents: number;
  totalInCents: number;
} {
  if (!input.taxRate || input.taxRate <= 0) {
    return { taxAmountInCents: 0, totalInCents: input.amountInCents };
  }

  if (input.taxInclusive) {
    const taxAmountInCents = Math.round((input.amountInCents * input.taxRate) / (10_000 + input.taxRate));
    return { taxAmountInCents, totalInCents: input.amountInCents };
  }

  const taxAmountInCents = Math.round((input.amountInCents * input.taxRate) / 10_000);
  return { taxAmountInCents, totalInCents: input.amountInCents + taxAmountInCents };
}
