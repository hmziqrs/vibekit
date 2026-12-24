import { formatDate } from "@hmziqrs/brand-core/i18n/format";
import { writeAuditLog } from "#lib/server/audit.ts";
import { transact, type Db, type Transaction } from "#lib/server/db/client.server.ts";
import {
  invoice,
  paymentMethod,
  stripeWebhookEvent,
  subscription,
  subscriptionEvent,
  subscriptionPlan,
  user,
} from "#lib/server/db/tables/index.ts";
import type { EmailService } from "#lib/server/email/index.ts";
import { createLogger } from "#lib/server/logger.ts";
import { enqueue } from "#lib/server/queue/queue.server.ts";
import { uuid } from "#lib/server/uuid.ts";
import { and, eq, isNull, ne } from "drizzle-orm";
import type Stripe from "stripe";

import { endLapsedSubscriptions } from "./subscription-service.ts";

const logger = createLogger("stripe-events");

export const CANCEL_REPLACED_JOB = "billing.cancel-replaced";

const CANCEL_ATTEMPTS = 24;
const MAX_RETRIES = 5;
const BACKOFF_BASE_MS = 1000;
const BACKOFF_MAX_MS = 60_000;
const DAY_MS = 86_400_000;
const STATUSES = ["active", "canceled", "incomplete", "past_due", "paused", "trialing"] as const;

const SETTLED: ReadonlySet<string> = new Set(["paid", "refunding", "void"]);

type Status = (typeof STATUSES)[number];
type Subscription = typeof subscription.$inferSelect;
type Fields = Record<string, unknown>;
type Mail = () => Promise<unknown>;

interface Context {
  tx: Transaction;
  event: { id: string; type: string; created: number; object: Fields; previous: Fields };
  emails: EmailService;
  mails: Mail[];
  audits: Parameters<typeof writeAuditLog>[1][];
}

export interface StripeEventDeps {
  db: Db;
  emails: EmailService;
  stripe: Stripe;
}

const fieldsOf = (value: unknown): Fields => (typeof value === "object" && value !== null ? (value as Fields) : {});

function idOf(value: unknown): string | null {
  if (typeof value === "string") return value;
  const { id } = fieldsOf(value);
  return typeof id === "string" ? id : null;
}

const dateOf = (seconds: unknown): Date | null => (seconds ? new Date(Number(seconds) * 1000) : null);

const shown = (seconds: unknown, fallback: string): string => {
  const date = dateOf(seconds);
  return date ? formatDate(date, "en") : fallback;
};

function statusOf(value: unknown): Status {
  return STATUSES.find((status) => status === value) ?? "paused";
}

function firstItem(sub: Fields): Fields {
  const { data } = fieldsOf(sub["items"]);
  return Array.isArray(data) ? fieldsOf(data[0]) : {};
}

function periodOf(sub: Fields, edge: "current_period_start" | "current_period_end"): Date | null {
  return dateOf(firstItem(sub)[edge] ?? sub[edge]);
}

function priceOf(sub: Fields): string | null {
  return idOf(firstItem(sub)["price"]) ?? idOf(sub["plan"]);
}

function invoiceSubscriptionId(object: Fields): string | null {
  const details = fieldsOf(fieldsOf(object["parent"])["subscription_details"]);
  return idOf(details["subscription"]) ?? idOf(object["subscription"]);
}

function localSubscription(tx: Transaction, stripeSubscriptionId: string | null): Subscription | undefined {
  if (!stripeSubscriptionId) return undefined;
  return tx.select().from(subscription).where(eq(subscription.stripeSubscriptionId, stripeSubscriptionId)).get();
}

function customerSubscription(tx: Transaction, customerId: string | null): Subscription | undefined {
  if (!customerId) return undefined;
  return tx.select().from(subscription).where(eq(subscription.stripeCustomerId, customerId)).get();
}

interface Ordering {
  lastEventAt?: number;
  startedAt?: number;
}

function orderingOf(sub: Pick<Subscription, "metadata">): Ordering {
  try {
    return fieldsOf(JSON.parse(sub.metadata ?? "{}"));
  } catch {
    return {};
  }
}

const isStale = ({ event }: Context, sub: Subscription): boolean =>
  event.created < Number(orderingOf(sub).lastEventAt ?? 0);

function applyToSubscription(
  { tx, event }: Context,
  sub: Subscription,
  values: Partial<typeof subscription.$inferInsert>,
): void {
  tx.update(subscription)
    .set({ ...values, metadata: JSON.stringify({ ...orderingOf(sub), lastEventAt: event.created }) })
    .where(eq(subscription.id, sub.id))
    .run();
}

const planById = (tx: Transaction, id: string) =>
  tx.select().from(subscriptionPlan).where(eq(subscriptionPlan.id, id)).get();

const planByPrice = (tx: Transaction, priceId: string | null) =>
  priceId ? tx.select().from(subscriptionPlan).where(eq(subscriptionPlan.stripePriceId, priceId)).get() : undefined;

function recipient(tx: Transaction, sub: Subscription | undefined) {
  if (!sub?.userId) return null;
  const row = tx.select({ email: user.email, name: user.name }).from(user).where(eq(user.id, sub.userId)).get();
  if (!row?.email) return null;
  const planName = planById(tx, sub.planId)?.name ?? "Unknown";
  return { email: row.email, planName, userName: row.name || "there" };
}

interface NewSubscription {
  customerId: string | null;
  organizationId: string | null;
  periodEnd: Date;
  periodStart: Date;
  planId: string;
  startedAt: number;
  status: Status;
  stripePriceId: string | null;
  stripeSubscriptionId: string;
  userId: string;
}

function enqueueCancellation(tx: Transaction, stripeSubscriptionId: string): void {
  enqueue(tx, {
    name: CANCEL_REPLACED_JOB,
    payload: { stripeSubscriptionId },
    dedupeKey: `${CANCEL_REPLACED_JOB}:${stripeSubscriptionId}`,
    maxAttempts: CANCEL_ATTEMPTS,
  });
}

function ownerScope(input: NewSubscription) {
  return input.organizationId
    ? eq(subscription.organizationId, input.organizationId)
    : and(eq(subscription.userId, input.userId), isNull(subscription.organizationId));
}

function hasNewerPaidSubscription(tx: Transaction, input: NewSubscription): boolean {
  return tx
    .select({ metadata: subscription.metadata, stripeSubscriptionId: subscription.stripeSubscriptionId })
    .from(subscription)
    .where(and(ownerScope(input), ne(subscription.status, "canceled")))
    .all()
    .some((live) => live.stripeSubscriptionId && Number(orderingOf(live).startedAt ?? 0) > input.startedAt);
}

function replaceEarlierSubscriptions(tx: Transaction, input: NewSubscription): void {
  const owner = { organizationId: input.organizationId, userId: input.userId };
  endLapsedSubscriptions(tx, owner);
  const scope = ownerScope(input);
  const replaced = tx
    .update(subscription)
    .set({ canceledAt: new Date(), status: "canceled" })
    .where(and(scope, ne(subscription.status, "canceled")))
    .returning({ id: subscription.id, stripeSubscriptionId: subscription.stripeSubscriptionId })
    .all();
  for (const { id, stripeSubscriptionId } of replaced) {
    if (!stripeSubscriptionId) continue;
    logger.warn("A second paid subscription replaced a live one", { id });
    enqueueCancellation(tx, stripeSubscriptionId);
  }
}

function insertSubscription({ tx, event }: Context, input: NewSubscription): void {
  const plan = planById(tx, input.planId);
  if (!plan) {
    logger.error("Stripe event names an unknown plan", { eventId: event.id });
    return;
  }
  const ended = input.status === "canceled";
  const outdated = !ended && hasNewerPaidSubscription(tx, input);
  if (outdated) enqueueCancellation(tx, input.stripeSubscriptionId);
  else if (!ended) replaceEarlierSubscriptions(tx, input);
  const status = outdated ? "canceled" : input.status;
  const id = uuid();
  tx.insert(subscription)
    .values({
      currentPeriodEnd: input.periodEnd,
      currentPeriodStart: input.periodStart,
      id,
      canceledAt: status === "canceled" ? new Date() : null,
      metadata: JSON.stringify({ lastEventAt: event.created, startedAt: input.startedAt }),
      organizationId: input.organizationId,
      planId: input.planId,
      status,
      stripeCustomerId: input.customerId,
      stripePriceId: input.stripePriceId,
      stripeSubscriptionId: input.stripeSubscriptionId,
      userId: input.userId,
    })
    .run();
  tx.insert(subscriptionEvent)
    .values({ id: uuid(), subscriptionId: id, toPlanId: input.planId, type: "created" })
    .run();
}

function metadataOf(object: Fields): Record<string, string | undefined> {
  return fieldsOf(object["metadata"]) as Record<string, string | undefined>;
}

function checkoutCompleted(context: Context): void {
  const { object } = context.event;
  const userId = idOf(object["client_reference_id"]);
  const stripeSubscriptionId = idOf(object["subscription"]);
  if (!userId || !stripeSubscriptionId || localSubscription(context.tx, stripeSubscriptionId)) return;
  const { planId, organizationId } = metadataOf(object);
  if (!planId) {
    logger.error("Webhook: checkout.session.completed missing planId in metadata");
    return;
  }
  const plan = planById(context.tx, planId);
  const days = plan?.interval === "year" ? 365 : 30;
  insertSubscription(context, {
    customerId: idOf(object["customer"]),
    organizationId: organizationId ?? null,
    periodEnd: new Date(Date.now() + days * DAY_MS),
    periodStart: new Date(),
    planId,
    startedAt: context.event.created,
    status: "active",
    stripePriceId: plan?.stripePriceId ?? null,
    stripeSubscriptionId,
    userId,
  });
}

function subscriptionCreated(context: Context, endedAs?: Status): void {
  const { object } = context.event;
  const stripeSubscriptionId = idOf(object);
  const metadata = metadataOf(object);
  const userId = metadata["userId"] ?? metadata["clientReferenceId"];
  if (!stripeSubscriptionId || !metadata["planId"] || !userId) return;
  if (localSubscription(context.tx, stripeSubscriptionId)) return;
  const status = endedAs ?? (object["status"] === undefined ? "active" : statusOf(object["status"]));
  if (status === "incomplete") return;
  insertSubscription(context, {
    customerId: idOf(object["customer"]),
    organizationId: metadata["organizationId"] ?? null,
    periodEnd: periodOf(object, "current_period_end") ?? new Date(Date.now() + 30 * DAY_MS),
    periodStart: periodOf(object, "current_period_start") ?? new Date(),
    planId: metadata["planId"],
    startedAt: Number(object["created"] ?? context.event.created),
    status,
    stripePriceId: priceOf(object),
    stripeSubscriptionId,
    userId,
  });
}

function announcePlanChange(context: Context, sub: Subscription): void {
  const { object, previous } = context.event;
  const before = priceOf(previous);
  const after = priceOf(object);
  if (!before || !after || before === after) return;
  const to = recipient(context.tx, sub);
  if (!to) return;
  const oldPlanName = planByPrice(context.tx, before)?.name ?? "Previous plan";
  const newPlanName = planByPrice(context.tx, after)?.name ?? "New plan";
  context.mails.push(() =>
    context.emails.sendPlanChanged(to.email, {
      effectiveDate: formatDate(new Date(), "en"),
      newPlanName,
      oldPlanName,
      userName: to.userName,
    }),
  );
}

function knownSubscription(context: Context, endedAs?: Status): Subscription | undefined {
  const stripeSubscriptionId = idOf(context.event.object);
  const known = localSubscription(context.tx, stripeSubscriptionId);
  if (known) return known;
  subscriptionCreated(context, endedAs);
  return localSubscription(context.tx, stripeSubscriptionId);
}

function subscriptionUpdated(context: Context): void {
  const { object } = context.event;
  const sub = knownSubscription(context);
  if (!sub || sub.status === "canceled" || isStale(context, sub)) return;
  announcePlanChange(context, sub);
  const plan = planByPrice(context.tx, priceOf(object));
  const periodEnd = periodOf(object, "current_period_end");
  const periodStart = periodOf(object, "current_period_start");
  const status = statusOf(object["status"]);
  const ends = status === "canceled" || object["cancel_at_period_end"] === true;
  applyToSubscription(context, sub, {
    canceledAt: ends ? (sub.canceledAt ?? new Date()) : null,
    ...(periodEnd ? { currentPeriodEnd: periodEnd } : {}),
    ...(periodStart ? { currentPeriodStart: periodStart } : {}),
    ...(plan ? { planId: plan.id, stripePriceId: plan.stripePriceId } : {}),
    status,
  });
}

function subscriptionDeleted(context: Context): void {
  const { object } = context.event;
  const sub = knownSubscription(context, "canceled");
  if (!sub || sub.status === "canceled") return;
  applyToSubscription(context, sub, { canceledAt: new Date(), status: "canceled" });
  const to = recipient(context.tx, sub);
  if (!to) return;
  const periodEnd = periodOf(object, "current_period_end");
  const endDate = periodEnd ? formatDate(periodEnd, "en") : "now";
  context.mails.push(() =>
    context.emails.sendSubscriptionCanceled(to.email, { endDate, planName: to.planName, userName: to.userName }),
  );
}

function trialWillEnd(context: Context): void {
  const { object } = context.event;
  const sub = localSubscription(context.tx, idOf(object));
  if (!sub || sub.status === "canceled" || isStale(context, sub)) return;
  applyToSubscription(context, sub, { status: "trialing" });
  const to = recipient(context.tx, sub);
  if (!to) return;
  const trialEndDate = shown(object["trial_end"], "soon");
  context.mails.push(() =>
    context.emails.sendTrialEndingSoon(to.email, { planName: to.planName, trialEndDate, userName: to.userName }),
  );
}

interface InvoiceRecord {
  amountInCents: number;
  status: "open" | "paid";
  sub: Subscription | undefined;
}

function settleInvoice(
  tx: Transaction,
  existing: typeof invoice.$inferSelect,
  { amountInCents, status }: Pick<InvoiceRecord, "amountInCents" | "status">,
): boolean {
  if (status !== "paid" || SETTLED.has(existing.status)) return false;
  tx.update(invoice).set({ amountInCents, paidAt: new Date(), status }).where(eq(invoice.id, existing.id)).run();
  return true;
}

function saveInvoice({ tx, event }: Context, { amountInCents, status, sub }: InvoiceRecord): boolean {
  const stripeInvoiceId = idOf(event.object);
  if (!stripeInvoiceId) return false;
  const existing = tx.select().from(invoice).where(eq(invoice.stripeInvoiceId, stripeInvoiceId)).get();
  const paidAt = status === "paid" ? new Date() : null;
  if (existing) return settleInvoice(tx, existing, { amountInCents, status });
  tx.insert(invoice)
    .values({
      amountInCents,
      currency: String(event.object["currency"]),
      dueDate: status === "open" ? (dateOf(event.object["due_date"]) ?? new Date()) : null,
      id: uuid(),
      organizationId: sub?.organizationId ?? null,
      paidAt,
      status,
      stripeInvoiceId,
      subscriptionId: sub?.id ?? null,
      userId: metadataOf(event.object)["userId"] ?? sub?.userId ?? null,
    })
    .run();
  return true;
}

function paymentSucceeded(context: Context): void {
  const { object } = context.event;
  const sub = localSubscription(context.tx, invoiceSubscriptionId(object));
  if (sub?.status === "past_due" && !isStale(context, sub)) applyToSubscription(context, sub, { status: "active" });
  const amountInCents = Number(object["amount_paid"]);
  if (!saveInvoice(context, { amountInCents, status: "paid", sub })) return;
  const to = recipient(context.tx, sub);
  if (!to) return;
  const amount = `$${(amountInCents / 100).toFixed(2)}`;
  const periodEnd = shown(object["period_end"], "next billing cycle");
  context.mails.push(() =>
    context.emails.sendPaymentSucceeded(to.email, {
      amount,
      periodEnd,
      planName: to.planName,
      userName: to.userName,
    }),
  );
}

function paymentFailed(context: Context): void {
  const { object } = context.event;
  const sub = localSubscription(context.tx, invoiceSubscriptionId(object));
  const stripeInvoiceId = idOf(object) ?? "";
  const existing = context.tx.select().from(invoice).where(eq(invoice.stripeInvoiceId, stripeInvoiceId)).get();
  if (existing && SETTLED.has(existing.status)) return;
  if (sub && sub.status !== "canceled" && !isStale(context, sub)) {
    applyToSubscription(context, sub, { status: "past_due" });
  }
  saveInvoice(context, { amountInCents: Number(object["amount_due"]), status: "open", sub });
  const to = recipient(context.tx, sub);
  if (!to) return;
  const nextAttempt = dateOf(object["next_payment_attempt"]);
  const retryDate = nextAttempt ? formatDate(nextAttempt, "en") : undefined;
  context.mails.push(() =>
    context.emails.sendPaymentFailed(to.email, { planName: to.planName, retryDate, userName: to.userName }),
  );
}

function invoiceUpcoming(context: Context): void {
  const { object } = context.event;
  const sub =
    localSubscription(context.tx, invoiceSubscriptionId(object)) ??
    customerSubscription(context.tx, idOf(object["customer"]));
  const to = sub?.status === "trialing" ? recipient(context.tx, sub) : null;
  if (!to) return;
  const trialEndDate = shown(object["period_end"], "next billing cycle");
  context.mails.push(() =>
    context.emails.sendTrialEndingSoon(to.email, { planName: to.planName, trialEndDate, userName: to.userName }),
  );
}

const textOf = (value: unknown) => (typeof value === "string" && value ? value : undefined);

function cardValues(object: Fields) {
  const card = fieldsOf(object["card"]);
  return {
    brand: textOf(card["brand"]),
    expiryMonth: card["exp_month"] ? Number(card["exp_month"]) : undefined,
    expiryYear: card["exp_year"] ? Number(card["exp_year"]) : undefined,
    last4: textOf(card["last4"]),
  };
}

function paymentMethodAttached({ tx, event }: Context): void {
  const id = idOf(event.object);
  const userId = customerSubscription(tx, idOf(event.object["customer"]))?.userId;
  if (!id || !userId) return;
  tx.insert(paymentMethod)
    .values({
      ...cardValues(event.object),
      id: uuid(),
      isDefault: false,
      stripePaymentMethodId: id,
      type: event.object["type"] === "bank_transfer" ? "bank_transfer" : "card",
      userId,
    })
    .onConflictDoNothing()
    .run();
}

function paymentMethodUpdated({ tx, event }: Context): void {
  const id = idOf(event.object);
  const values = cardValues(event.object);
  if (!id || Object.values(values).every((value) => value === undefined)) return;
  tx.update(paymentMethod).set(values).where(eq(paymentMethod.stripePaymentMethodId, id)).run();
}

function paymentMethodDetached({ tx, event }: Context): void {
  const id = idOf(event.object);
  if (id) tx.delete(paymentMethod).where(eq(paymentMethod.stripePaymentMethodId, id)).run();
}

function chargeRefunded({ tx, event, audits }: Context): void {
  const stripeInvoiceId = idOf(event.object["invoice"]);
  if (!stripeInvoiceId || event.object["refunded"] === false) return;
  const voided = tx
    .update(invoice)
    .set({ status: "void" })
    .where(and(eq(invoice.stripeInvoiceId, stripeInvoiceId), ne(invoice.status, "void")))
    .returning({ id: invoice.id, userId: invoice.userId })
    .all();
  for (const row of voided) {
    audits.push({ action: "billing.invoice.void", entityId: row.id, entityType: "invoice", userId: null });
  }
}

function customerUpdated({ tx, event, audits }: Context): void {
  const customerId = idOf(event.object);
  const userId = customerSubscription(tx, customerId)?.userId;
  if (!customerId || !userId) return;
  audits.push({
    action: "billing.customer_updated",
    entityId: customerId,
    entityType: "subscription",
    metadata: { customerId },
    userId,
  });
}

const HANDLERS: Record<string, (context: Context) => void> = {
  "charge.refunded": chargeRefunded,
  "checkout.session.completed": checkoutCompleted,
  "checkout.session.expired": () => {},
  "customer.subscription.created": (context) => subscriptionCreated(context),
  "customer.subscription.deleted": subscriptionDeleted,
  "customer.subscription.trial_will_end": trialWillEnd,
  "customer.subscription.updated": subscriptionUpdated,
  "customer.updated": customerUpdated,
  "invoice.payment_failed": paymentFailed,
  "invoice.payment_succeeded": paymentSucceeded,
  "invoice.upcoming": invoiceUpcoming,
  "payment_method.attached": paymentMethodAttached,
  "payment_method.detached": paymentMethodDetached,
  "payment_method.updated": paymentMethodUpdated,
};

async function refundedInvoice(stripe: Stripe, charge: Fields): Promise<string | null> {
  const direct = idOf(charge["invoice"]);
  const intent = idOf(charge["payment_intent"]);
  if (direct || !intent || charge["refunded"] === false) return direct;
  const payments = await stripe.invoicePayments.list({
    limit: 1,
    payment: { payment_intent: intent, type: "payment_intent" },
  });
  return idOf(payments.data[0]?.invoice);
}

async function eventObject(stripe: Stripe, event: Stripe.Event): Promise<Fields> {
  const object = fieldsOf(event.data.object);
  if (event.type !== "charge.refunded") return object;
  return { ...object, invoice: await refundedInvoice(stripe, object) };
}

export type StripeOutcome = "duplicate" | "processed" | "unhandled";

export async function processStripeEvent(
  { db, emails, stripe }: StripeEventDeps,
  event: Stripe.Event,
): Promise<StripeOutcome> {
  const object = await eventObject(stripe, event);
  const previous = fieldsOf(fieldsOf(event.data)["previous_attributes"]);
  const mails: Mail[] = [];
  let sending: Promise<unknown>[] = [];
  const audits: Context["audits"] = [];
  const outcome = transact(db, (tx): StripeOutcome => {
    tx.insert(stripeWebhookEvent)
      .values({ eventId: event.id, eventType: event.type, id: uuid(), status: "pending" })
      .onConflictDoNothing()
      .run();
    const claim = tx.select().from(stripeWebhookEvent).where(eq(stripeWebhookEvent.eventId, event.id)).get();
    if (claim?.status === "processed") return "duplicate";
    const handler = HANDLERS[event.type];
    const context = { id: event.id, type: event.type, created: event.created ?? 0, object, previous };
    handler?.({ tx, event: context, emails, mails, audits });
    sending = mails.map((mail) => mail());
    tx.update(stripeWebhookEvent)
      .set({
        errorMessage: handler ? null : `Unhandled event type: ${event.type}`,
        nextRetryAt: null,
        processedAt: new Date(),
        status: handler ? "processed" : "unhandled",
      })
      .where(eq(stripeWebhookEvent.eventId, event.id))
      .run();
    return handler ? "processed" : "unhandled";
  });
  for (const entry of audits) {
    await writeAuditLog(db, entry);
  }
  const sent = await Promise.allSettled(sending);
  for (const result of sent) {
    if (result.status === "rejected") logger.error("Failed to send billing email", { error: result.reason });
  }
  return outcome;
}

export function recordStripeFailure(db: Db, event: { id: string; type: string }, error: unknown): void {
  const errorMessage = error instanceof Error ? error.message : "Unknown error";
  transact(db, (tx) => {
    tx.insert(stripeWebhookEvent)
      .values({ eventId: event.id, eventType: event.type, id: uuid(), status: "pending" })
      .onConflictDoNothing()
      .run();
    const row = tx.select().from(stripeWebhookEvent).where(eq(stripeWebhookEvent.eventId, event.id)).get();
    if (!row || row.status === "processed") return;
    const retry = row.retryCount < MAX_RETRIES;
    const delay = Math.min(BACKOFF_BASE_MS * 5 ** row.retryCount, BACKOFF_MAX_MS);
    tx.update(stripeWebhookEvent)
      .set({
        errorMessage,
        nextRetryAt: retry ? new Date(Date.now() + delay) : null,
        retryCount: row.retryCount + 1,
        status: retry ? "retrying" : "failed",
      })
      .where(eq(stripeWebhookEvent.id, row.id))
      .run();
  });
}

export const MAX_STRIPE_RETRIES = MAX_RETRIES;
