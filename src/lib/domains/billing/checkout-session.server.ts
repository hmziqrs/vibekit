import { and, desc, eq, gt, isNotNull, isNull, or } from "drizzle-orm";
import type Stripe from "stripe";

import { transact, type Db } from "#lib/server/db/client.server.ts";
import { checkoutSession, coupon, couponRedemption, subscription } from "#lib/server/db/tables/index.ts";
import { ConflictError } from "#lib/server/errors.ts";

const sessionIdFor = (db: Db, ownerKey: string): string | undefined =>
  db.select().from(checkoutSession).where(eq(checkoutSession.ownerKey, ownerKey)).get()?.sessionId;

function isRecorded(db: Db, stripeSubscriptionId: string): boolean {
  const found = db
    .select({ id: subscription.id })
    .from(subscription)
    .where(eq(subscription.stripeSubscriptionId, stripeSubscriptionId))
    .get();
  return found !== undefined;
}

async function expireIfOpen(stripe: Stripe, sessionId: string): Promise<Stripe.Checkout.Session | null> {
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.status === "open") await stripe.checkout.sessions.expire(sessionId);
    return session;
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code !== "resource_missing") throw error;
    return null;
  }
}

export async function retirePreviousCheckout(db: Db, stripe: Stripe, ownerKey: string): Promise<string | undefined> {
  const sessionId = sessionIdFor(db, ownerKey);
  if (!sessionId) return undefined;
  const session = await expireIfOpen(stripe, sessionId);
  const paidFor = session?.status === "complete" ? session.subscription : null;
  const stripeSubscriptionId = typeof paidFor === "string" ? paidFor : paidFor?.id;
  if (stripeSubscriptionId && !isRecorded(db, stripeSubscriptionId)) {
    throw new ConflictError("Your last payment is still being processed");
  }
  return sessionId;
}

export async function rememberCheckout(
  db: Db,
  stripe: Stripe,
  { ownerKey, sessionId, retired }: { ownerKey: string; sessionId: string; retired: string | undefined },
): Promise<void> {
  const displaced = transact(db, (tx) => {
    const current = tx.select().from(checkoutSession).where(eq(checkoutSession.ownerKey, ownerKey)).get();
    tx.insert(checkoutSession)
      .values({ ownerKey, sessionId })
      .onConflictDoUpdate({ target: checkoutSession.ownerKey, set: { sessionId, updatedAt: new Date() } })
      .run();
    return current?.sessionId;
  });
  if (displaced && displaced !== retired && displaced !== sessionId) await expireIfOpen(stripe, displaced);
}

export function unusedStripeCoupon(db: Db, userId: string): string | undefined {
  const redeemed = db
    .select({ redeemedAt: couponRedemption.createdAt, stripeCouponId: coupon.stripeCouponId })
    .from(couponRedemption)
    .innerJoin(coupon, eq(couponRedemption.couponId, coupon.id))
    .where(
      and(
        eq(couponRedemption.userId, userId),
        eq(coupon.active, true),
        eq(coupon.valid, true),
        isNotNull(coupon.stripeCouponId),
        or(isNull(coupon.redeemBy), gt(coupon.redeemBy, new Date())),
      ),
    )
    .orderBy(desc(couponRedemption.createdAt))
    .limit(1)
    .get();
  if (!redeemed?.stripeCouponId) return undefined;
  const boughtSince = db
    .select({ id: subscription.id })
    .from(subscription)
    .where(
      and(
        eq(subscription.userId, userId),
        isNotNull(subscription.stripeSubscriptionId),
        gt(subscription.createdAt, redeemed.redeemedAt),
      ),
    )
    .get();
  return boughtSince ? undefined : redeemed.stripeCouponId;
}
