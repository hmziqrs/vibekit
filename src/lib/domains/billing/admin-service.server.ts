import { and, desc, eq } from "drizzle-orm";
import type { z } from "zod/v4";

import { createStripeCoupon, getStripeClient, verifyWebhookSignature } from "./stripe.server.ts";
import { MAX_STRIPE_RETRIES, processStripeEvent, recordStripeFailure } from "./stripe-events.server.ts";
import {
  createCoupon,
  createPlan,
  deactivatePlan,
  getCouponByCode,
  getCouponById,
  getPlanById,
  getPlanBySlug,
  getStripeEvent,
  updateCoupon,
  updatePlan,
} from "./subscriptions.server.ts";
import { dbCount } from "#lib/server/db/helpers.server.ts";
import { auditLog, invoice } from "#lib/server/db/tables/index.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { createEmailService } from "#lib/server/email/index.ts";
import { BadRequestError, ConflictError, NotFoundError } from "#lib/server/errors.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { createLogger } from "#lib/server/logger.ts";

import type {
  createCouponSchema,
  createPlanSchema,
  refundSchema,
  updateCouponSchema,
  updatePlanSchema,
} from "./contract.ts";
import { auditBilling, requireStripe } from "./service.server.ts";

const logger = createLogger("billing-admin");

type BillingDeps = Pick<Deps, "db" | "env" | "email">;
type Invoice = typeof invoice.$inferSelect;

function nonEmpty(input: object): void {
  if (Object.values(input).every((value) => value === undefined)) throw new BadRequestError("No fields to update");
}

export async function addPlan({ db }: BillingDeps, adminId: string, input: z.infer<typeof createPlanSchema>) {
  if (await getPlanBySlug(db, input.slug)) throw new ConflictError("Plan slug already exists");
  const plan = await createPlan(db, input);
  await auditBilling(db, adminId, "billing.plan.create", plan?.id ?? input.slug, { slug: input.slug });
  return plan;
}

export async function editPlan(
  { db }: BillingDeps,
  adminId: string,
  id: string,
  input: z.infer<typeof updatePlanSchema>,
) {
  nonEmpty(input);
  if (!(await getPlanById(db, id))) throw new NotFoundError();
  const plan = await updatePlan(db, id, input);
  await auditBilling(db, adminId, "billing.plan.update", id, { fields: Object.keys(input) });
  return plan;
}

export async function removePlan({ db }: BillingDeps, adminId: string, id: string) {
  if (!(await getPlanById(db, id))) throw new NotFoundError();
  await deactivatePlan(db, id);
  await auditBilling(db, adminId, "billing.plan.delete", id);
  return { success: true };
}

export async function addCoupon(deps: BillingDeps, adminId: string, input: z.infer<typeof createCouponSchema>) {
  const { db, env } = deps;
  if (await getCouponByCode(db, input.code)) throw new ConflictError("Coupon code already exists");
  const stripe = getStripeClient(env.STRIPE_SECRET_KEY);
  let stripeCouponId: string | undefined;
  if (stripe) {
    try {
      ({ stripeCouponId } = await createStripeCoupon(stripe, input));
    } catch (error) {
      logger.error("Stripe coupon creation failed", { error });
      throw new ApiError(500, "internal", "Failed to create Stripe coupon");
    }
  }
  const coupon = await createCoupon(db, { ...input, stripeCouponId });
  await auditBilling(db, adminId, "billing.coupon.create", coupon?.id ?? input.code);
  return coupon;
}

export async function editCoupon(
  { db }: BillingDeps,
  adminId: string,
  id: string,
  input: z.infer<typeof updateCouponSchema>,
) {
  nonEmpty(input);
  if (!(await getCouponById(db, id))) throw new NotFoundError();
  const coupon = await updateCoupon(db, id, input);
  await auditBilling(db, adminId, "billing.coupon.update", id, { fields: Object.keys(input) });
  return coupon;
}

export async function removeCoupon({ db }: BillingDeps, adminId: string, id: string) {
  if (!(await getCouponById(db, id))) throw new NotFoundError();
  await updateCoupon(db, id, { active: false });
  await auditBilling(db, adminId, "billing.coupon.delete", id);
  return { success: true };
}

function refundable(deps: BillingDeps, input: z.infer<typeof refundSchema>) {
  const row = deps.db.select().from(invoice).where(eq(invoice.id, input.invoiceId)).get();
  if (!row) throw new NotFoundError();
  const { stripeInvoiceId } = row;
  if (!stripeInvoiceId) throw new BadRequestError("Invoice has no Stripe ID, so it cannot be refunded");
  if (row.status === "void") throw new BadRequestError("Invoice already refunded");
  if (row.status === "draft") throw new BadRequestError("Invoice is a draft, so it cannot be refunded");
  if (input.amountInCents && input.amountInCents > row.amountInCents) {
    throw new BadRequestError("Refund amount exceeds invoice total");
  }
  return { ...row, stripeInvoiceId };
}

const UNKNOWN_OUTCOME = new Set(["StripeAPIError", "StripeConnectionError"]);

function recordedRefunds(db: BillingDeps["db"], invoiceId: string): Promise<number> {
  const recorded = and(eq(auditLog.action, "billing.invoice.refund"), eq(auditLog.entityId, invoiceId));
  return dbCount(db, auditLog, recorded);
}

function markRefunding(db: BillingDeps["db"], id: string, from: Invoice["status"]): void {
  const marked = db
    .update(invoice)
    .set({ status: "refunding" })
    .where(and(eq(invoice.id, id), eq(invoice.status, from)))
    .returning({ id: invoice.id })
    .all();
  if (marked.length === 0) throw new ConflictError("The invoice changed, try again");
}

function leaveRefunding(db: BillingDeps["db"], id: string, status: Invoice["status"]): void {
  db.update(invoice)
    .set({ status })
    .where(and(eq(invoice.id, id), eq(invoice.status, "refunding")))
    .run();
}

export async function refundInvoice(deps: BillingDeps, adminId: string, input: z.infer<typeof refundSchema>) {
  const row = refundable(deps, input);
  const stripe = requireStripe(deps);
  const amount = input.amountInCents;
  const before = row.status === "refunding" ? "paid" : row.status;
  const key = `refund-${row.id}-${amount ?? "full"}-${await recordedRefunds(deps.db, row.id)}`;
  markRefunding(deps.db, row.id, row.status);
  let refund: Awaited<ReturnType<typeof stripe.refunds.create>>;
  try {
    const payments = await stripe.invoicePayments.list({ invoice: row.stripeInvoiceId, limit: 1, status: "paid" });
    const paymentIntent = payments.data[0]?.payment.payment_intent;
    if (!paymentIntent) throw new Error("The invoice has no payment to refund");
    refund = await stripe.refunds.create(
      {
        payment_intent: typeof paymentIntent === "string" ? paymentIntent : paymentIntent.id,
        reason: input.reason ?? "requested_by_customer",
        ...(amount ? { amount } : {}),
      },
      { idempotencyKey: key },
    );
  } catch (error) {
    logger.error("Refund failed", { error });
    const type = (error as { type?: string } | null)?.type ?? "";
    if (!UNKNOWN_OUTCOME.has(type)) leaveRefunding(deps.db, row.id, before);
    throw new ApiError(500, "internal", "Refund failed");
  }
  const full = !amount || amount >= row.amountInCents;
  leaveRefunding(deps.db, row.id, full ? "void" : "paid");
  await auditBilling(deps.db, adminId, "billing.invoice.refund", row.id, { amount: refund.amount, full });
  return { refund: { amount: refund.amount, id: refund.id, status: refund.status } };
}

function eventDeps(deps: BillingDeps) {
  const stripe = requireStripe(deps);
  return { db: deps.db, emails: createEmailService(deps.email, deps.env.origin), stripe };
}

export async function retryStripeEvent(deps: BillingDeps, adminId: string, id: string) {
  const record = await getStripeEvent(deps.db, id);
  if (!record) throw new BadRequestError("Event not found");
  if (record.status === "processed") throw new BadRequestError("Event already processed");
  if (record.retryCount >= MAX_STRIPE_RETRIES) throw new BadRequestError("Max retries exceeded");
  const context = eventDeps(deps);
  let event: Awaited<ReturnType<typeof context.stripe.events.retrieve>>;
  try {
    event = await context.stripe.events.retrieve(record.eventId);
  } catch (error) {
    logger.error("Stripe event retrieval failed", { error });
    throw new ApiError(502, "upstream_failed", "Stripe did not return the event");
  }
  try {
    await processStripeEvent(context, event);
  } catch (error) {
    recordStripeFailure(deps.db, event, error);
    throw error;
  }
  await auditBilling(deps.db, adminId, "billing.stripe_event.retry", id);
  return { message: "Event processed", success: true };
}

export function listInvoices(db: Deps["db"], { limit, offset }: { limit: number; offset: number }): Invoice[] {
  return db.select().from(invoice).orderBy(desc(invoice.createdAt)).limit(limit).offset(offset).all();
}

interface SignedEvent {
  signature: string | null;
  readBody: () => Promise<string>;
}

export async function receiveStripeEvent(deps: BillingDeps, { signature, readBody }: SignedEvent) {
  const stripe = getStripeClient(deps.env.STRIPE_SECRET_KEY);
  const webhookSecret = deps.env.stripeWebhookSecret;
  if (!stripe || !webhookSecret) throw new ApiError(503, "unavailable", "Billing not configured");
  if (!signature) throw new BadRequestError("Missing signature");
  const body = await readBody();
  let event: Awaited<ReturnType<typeof verifyWebhookSignature>>;
  try {
    event = await verifyWebhookSignature(stripe, { body, signature, webhookSecret });
  } catch {
    throw new BadRequestError("Invalid signature");
  }
  try {
    const outcome = await processStripeEvent(eventDeps(deps), event);
    return outcome === "duplicate" ? { duplicate: true, received: true } : { received: true };
  } catch (error) {
    logger.error("Webhook processing failed", { error });
    try {
      recordStripeFailure(deps.db, event, error);
    } catch (recordError) {
      logger.error("Failed to record webhook failure", { error: recordError });
    }
    throw new ApiError(500, "internal", "Webhook processing failed");
  }
}
