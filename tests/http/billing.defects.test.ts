import { createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { afterAll, beforeAll, describe, expect, it, mock } from "bun:test";
import { and, eq } from "drizzle-orm";

import { getStripeClient } from "#lib/domains/billing/stripe.server.ts";
import * as tables from "#lib/server/db/tables/index.ts";

const { handle } = await import("#src/hooks.server.ts");
const KEY = "sk_test_vibekit_billing";
const SECRET = "whsec_vibekit_billing";
function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("expected a value");
  return value;
}

const stripe = present(getStripeClient(KEY));
const previous = { key: deps.env.STRIPE_SECRET_KEY, secret: deps.env.stripeWebhookSecret };

function configure(on: boolean): void {
  deps.env.STRIPE_SECRET_KEY = on ? KEY : undefined;
  deps.env.stripeWebhookSecret = on ? SECRET : undefined;
}

beforeAll(() => configure(true));
afterAll(() => {
  deps.env.STRIPE_SECRET_KEY = previous.key;
  deps.env.stripeWebhookSecret = previous.secret;
});

const adminId = createUser({ role: "admin", twoFactorEnabled: true });
const admin = { id: adminId, cookie: sessionCookie(adminId) };
const person = () => {
  const id = createUser();
  return { id, cookie: sessionCookie(id) };
};
type Person = ReturnType<typeof person>;

function call(who: Person, method: string, path: string, body?: unknown) {
  const text = body === undefined ? "" : JSON.stringify(body);
  return send(path, {
    method,
    headers: {
      cookie: who.cookie,
      origin: ORIGIN,
      "content-type": "application/json",
      "content-length": String(Buffer.byteLength(text)),
    },
    ...(body === undefined ? {} : { body: text }),
  });
}

function addPlan(values: Partial<typeof tables.subscriptionPlan.$inferInsert> = {}): string {
  const id = Bun.randomUUIDv7();
  deps.db
    .insert(tables.subscriptionPlan)
    .values({ id, interval: "month", name: `Plan ${id}`, priceInCents: 1000, slug: id, stripePriceId: id, ...values })
    .run();
  return id;
}

function addSubscription(userId: string, values: Partial<typeof tables.subscription.$inferInsert> = {}) {
  const id = Bun.randomUUIDv7();
  deps.db
    .insert(tables.subscription)
    .values({
      id,
      userId,
      planId: values.planId ?? addPlan(),
      status: "active",
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 86_400_000),
      stripeCustomerId: `cus_${id}`,
      stripeSubscriptionId: `sub_${id}`,
      ...values,
    })
    .run();
  return present(deps.db.select().from(tables.subscription).where(eq(tables.subscription.id, id)).get());
}

function addInvoice(userId: string, values: Partial<typeof tables.invoice.$inferInsert> = {}) {
  const id = Bun.randomUUIDv7();
  deps.db
    .insert(tables.invoice)
    .values({ id, userId, amountInCents: 1000, status: "paid", stripeInvoiceId: `in_${id}`, ...values })
    .run();
  return id;
}

const stored = (id: string) =>
  present(deps.db.select().from(tables.subscription).where(eq(tables.subscription.id, id)).get());
const invoiceRow = (id: string) =>
  present(deps.db.select().from(tables.invoice).where(eq(tables.invoice.id, id)).get());
const actionsOn = (id: string) =>
  deps.db
    .select()
    .from(tables.auditLog)
    .where(eq(tables.auditLog.entityId, id))
    .all()
    .map((row) => row.action);
const mailsTo = (userId: string) =>
  deps.db
    .select()
    .from(tables.job)
    .where(eq(tables.job.name, "email.send"))
    .all()
    .filter((row) => row.payload["to"] === `${userId}@example.com`);

const eventOf = (type: string, object: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  id: `evt_${Bun.randomUUIDv7()}`,
  object: "event",
  type,
  created: Math.floor(Date.now() / 1000),
  data: { object, ...extra },
});

type Hop = { event: unknown; resolve: (event: unknown) => Promise<Response> };

async function post(path: string, body: string, signature: string): Promise<Response> {
  const route = path.startsWith("/api/")
    ? await import("#src/routes/api/billing/webhooks/stripe/+server.ts")
    : await import("#src/routes/billing/webhooks/stripe/+server.ts");
  const request = new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "content-length": String(Buffer.byteLength(body)),
      "stripe-signature": signature,
    },
    body,
  });
  const event = {
    request,
    url: new URL(request.url),
    route: { id: null },
    locals: {},
    getClientAddress: () => "203.0.113.20",
  };
  return (handle as unknown as (hop: Hop) => Promise<Response>)({
    event,
    resolve: (next) => (route.POST as unknown as (event: unknown) => Promise<Response>)(next),
  });
}

async function deliver(event: object, path = "/api/billing/webhooks/stripe") {
  const payload = JSON.stringify(event);
  const signature = await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret: SECRET });
  return post(path, payload, signature);
}

describe("Stripe webhook", () => {
  it("A-01 answers a signed event on both public paths", async () => {
    for (const path of ["/api/billing/webhooks/stripe", "/billing/webhooks/stripe"]) {
      const response = await deliver(eventOf("checkout.session.expired", {}), path);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ received: true });
    }
  });

  it("A-20 verifies the signature under Bun and refuses a wrong one", async () => {
    expect((await deliver(eventOf("checkout.session.expired", {}))).status).toBe(200);
    const bad = await post("/api/billing/webhooks/stripe", "{}", "t=1,v1=00");
    expect(bad.status).toBe(400);
  });

  it("A-34 reads the period from the subscription items", async () => {
    const who = person();
    const sub = addSubscription(who.id);
    const end = Math.floor(Date.now() / 1000) + 5 * 86_400;
    const response = await deliver(
      eventOf("customer.subscription.updated", {
        id: sub.stripeSubscriptionId,
        status: "active",
        items: { data: [{ current_period_start: end - 86_400, current_period_end: end }] },
      }),
    );
    expect(response.status).toBe(200);
    expect(stored(sub.id).currentPeriodEnd.getTime()).toBe(end * 1000);
  });

  it("A-21 clears past_due when the same invoice is paid later", async () => {
    const who = person();
    const sub = addSubscription(who.id);
    const object = {
      id: `in_${sub.id}`,
      currency: "usd",
      amount_due: 1000,
      amount_paid: 1000,
      parent: { subscription_details: { subscription: sub.stripeSubscriptionId } },
    };
    await deliver(eventOf("invoice.payment_failed", object));
    expect(stored(sub.id).status).toBe("past_due");
    await deliver(eventOf("invoice.payment_succeeded", object));
    expect(stored(sub.id).status).toBe("active");
    const invoices = deps.db.select().from(tables.invoice).where(eq(tables.invoice.userId, who.id)).all();
    expect(invoices.map((row) => row.status)).toEqual(["paid"]);
  });

  it("A-35 processes an event delivered twice at once only once", async () => {
    const who = person();
    const sub = addSubscription(who.id);
    const event = eventOf("customer.subscription.deleted", { id: sub.stripeSubscriptionId });
    const responses = await Promise.all([deliver(event), deliver(event)]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(mailsTo(who.id)).toHaveLength(1);
  });

  it("A-22 ends access only when Stripe deletes the subscription", async () => {
    const who = person();
    const sub = addSubscription(who.id);
    await deliver(eventOf("customer.subscription.deleted", { id: sub.stripeSubscriptionId }));
    expect(stored(sub.id).status).toBe("canceled");
  });

  it("c:B32 runs the event again when an admin retries it", async () => {
    const who = person();
    const sub = addSubscription(who.id);
    const event = eventOf("customer.subscription.deleted", { id: sub.stripeSubscriptionId });
    const id = Bun.randomUUIDv7();
    deps.db
      .insert(tables.stripeWebhookEvent)
      .values({ id, eventId: event.id, eventType: event.type, status: "failed", retryCount: 1 })
      .run();
    stripe.events.retrieve = mock(() => Promise.resolve(event)) as unknown as typeof stripe.events.retrieve;
    const response = await call(admin, "POST", `/api/admin/billing/stripe-events/${id}/retry`);
    expect(response.status).toBe(200);
    expect(stored(sub.id).status).toBe("canceled");
  });
});

describe("checkout, portal and cancel", () => {
  const urls = { successUrl: "/done", cancelUrl: "/back" };

  it("A-08 refuses a paid plan when Stripe is not configured", async () => {
    const who = person();
    configure(false);
    const response = await call(who, "POST", "/api/billing/checkout", { ...urls, planId: addPlan() });
    configure(true);
    expect(response.status).toBe(503);
    const rows = deps.db.select().from(tables.subscription).where(eq(tables.subscription.userId, who.id)).all();
    expect(rows).toEqual([]);
  });

  it("A-08 refuses a checkout for an organization the caller is not in", async () => {
    const owner = person();
    const orgId = Bun.randomUUIDv7();
    deps.db.insert(tables.organization).values({ id: orgId, name: "Other", slug: orgId, ownerId: owner.id }).run();
    const planId = addPlan({ priceInCents: 0, stripePriceId: null });
    const response = await call(person(), "POST", "/api/billing/checkout", { ...urls, planId, organizationId: orgId });
    expect(response.status).toBe(403);
    const rows = deps.db.select().from(tables.subscription).where(eq(tables.subscription.organizationId, orgId)).all();
    expect(rows).toEqual([]);
  });

  it("A-19 refuses a return URL that only shares a prefix with the origin", async () => {
    const who = person();
    addSubscription(who.id);
    const create = mock(() => Promise.resolve({ url: "https://billing.stripe.test/session" }));
    stripe.billingPortal.sessions.create = create as unknown as typeof stripe.billingPortal.sessions.create;
    const response = await call(who, "POST", "/api/billing/portal", { returnUrl: `${ORIGIN}.evil.test/x` });
    expect(response.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it("c:B27 sends absolute URLs to Stripe", async () => {
    const create = mock((_input: unknown) => Promise.resolve({ id: "cs_1", url: "https://checkout.stripe.test/1" }));
    stripe.checkout.sessions.create = create as unknown as typeof stripe.checkout.sessions.create;
    const response = await call(person(), "POST", "/api/billing/checkout", { ...urls, planId: addPlan() });
    expect(response.status).toBe(200);
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      success_url: `${ORIGIN}/done`,
      cancel_url: `${ORIGIN}/back`,
    });
  });

  it("c:B28 keeps access until the paid period ends", async () => {
    const who = person();
    const sub = addSubscription(who.id);
    stripe.subscriptions.update = mock(() =>
      Promise.resolve({ cancel_at_period_end: true }),
    ) as unknown as typeof stripe.subscriptions.update;
    expect((await call(who, "POST", "/api/billing/cancel")).status).toBe(200);
    const response = await call(who, "GET", "/api/billing/subscription");
    const body = (await response.json()) as { subscription: { id: string; canceledAt: string | null } | null };
    expect(body.subscription?.id).toBe(sub.id);
    expect(body.subscription?.canceledAt).not.toBeNull();
    expect(stored(sub.id).status).toBe("active");
  });
});

describe("overview, refunds, coupons and payment methods", () => {
  it("c:B19 names the plans in the overview", async () => {
    const planId = addPlan({ name: "Overview plan" });
    addSubscription(person().id, { planId });
    const response = await call(admin, "GET", "/api/admin/billing/overview");
    const body = (await response.json()) as { planDistribution: { count: number; planName: string }[] };
    expect(body.planDistribution).toContainEqual({ count: 1, planName: "Overview plan" });
  });

  const fakeRefunds = () => {
    stripe.invoicePayments.list = mock(() =>
      Promise.resolve({
        data: [{ payment: { payment_intent: "pi_1" } }],
      }),
    ) as unknown as typeof stripe.invoicePayments.list;
    stripe.refunds.create = mock(() =>
      Promise.resolve({
        amount: 100,
        id: "re_1",
        status: "succeeded",
      }),
    ) as unknown as typeof stripe.refunds.create;
  };

  it("c:B20 keeps the invoice after a partial refund", async () => {
    fakeRefunds();
    const invoiceId = addInvoice(person().id);
    const response = await call(admin, "POST", "/api/admin/billing/refund", { invoiceId, amountInCents: 100 });
    expect(response.status).toBe(200);
    expect(invoiceRow(invoiceId).status).toBe("paid");
  });

  it("c:B25 records an audit entry when a refund voids an invoice", async () => {
    fakeRefunds();
    const invoiceId = addInvoice(person().id);
    await call(admin, "POST", "/api/admin/billing/refund", { invoiceId });
    expect(invoiceRow(invoiceId).status).toBe("void");
    expect(actionsOn(invoiceId)).toEqual(["billing.invoice.refund"]);
  });

  it("c:B23 lets one user redeem a coupon once", async () => {
    const couponId = Bun.randomUUIDv7();
    deps.db
      .insert(tables.coupon)
      .values({ id: couponId, code: couponId.toUpperCase(), name: "Once", percentOff: 10, maxRedemptions: 5 })
      .run();
    const who = person();
    const redeem = () => call(who, "POST", "/api/billing/coupons/redeem", { code: couponId });
    expect((await redeem()).status).toBe(200);
    expect((await redeem()).status).toBe(400);
    const row = deps.db.select().from(tables.coupon).where(eq(tables.coupon.id, couponId)).get();
    expect(row?.timesRedeemed).toBe(1);
  });

  it("b:B34 keeps the payment method when Stripe cannot detach it", async () => {
    const who = person();
    const id = Bun.randomUUIDv7();
    deps.db.insert(tables.paymentMethod).values({ id, userId: who.id, stripePaymentMethodId: id, type: "card" }).run();
    stripe.paymentMethods.detach = mock(() => Promise.reject(new Error("Stripe is down")));
    const response = await call(who, "POST", "/api/billing/payment-methods/detach", { paymentMethodId: id });
    expect(response.status).toBe(400);
    const kept = deps.db
      .select()
      .from(tables.paymentMethod)
      .where(and(eq(tables.paymentMethod.id, id), eq(tables.paymentMethod.userId, who.id)))
      .all();
    expect(kept).toHaveLength(1);
  });
});

describe("admin plan and coupon writes", () => {
  it("c:B07 answers 400 to an empty plan or coupon update", async () => {
    const couponId = Bun.randomUUIDv7();
    deps.db.insert(tables.coupon).values({ id: couponId, code: couponId, name: "Empty", percentOff: 5 }).run();
    expect((await call(admin, "PATCH", `/api/admin/billing/plans/${addPlan()}`, {})).status).toBe(400);
    expect((await call(admin, "PATCH", `/api/admin/billing/coupons/${couponId}`, {})).status).toBe(400);
  });

  it("c:B07b answers 409 to a second plan with the same slug", async () => {
    const plan = { interval: "month", name: "Twice", priceInCents: 1, slug: `twice-${Date.now()}` };
    expect((await call(admin, "POST", "/api/admin/billing/plans", plan)).status).toBe(201);
    expect((await call(admin, "POST", "/api/admin/billing/plans", plan)).status).toBe(409);
  });
});
