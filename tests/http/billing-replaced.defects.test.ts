import { createUser, deps, loadModules } from "#root/tests/http/gateway-harness.ts";
import { afterAll, beforeAll, beforeEach, describe, expect, it, mock } from "bun:test";
import { and, eq } from "drizzle-orm";
import type Stripe from "stripe";

import { getStripeClient } from "#lib/domains/billing/stripe.server.ts";
import { createEmailService } from "#lib/server/email/index.ts";
import { processStripeEvent } from "#lib/domains/billing/stripe-events.server.ts";
import * as tables from "#lib/server/db/tables/index.ts";
import type { DomainJobModule } from "#lib/server/http/route-modules.server.ts";
import { call, createOrg, person } from "#root/tests/http/orgs-client.ts";

const { jobModules } = await import("#src/jobs.server.ts");
const domainJobs = await loadModules<DomainJobModule>("src/lib/domains/*/jobs.server.ts");

const CANCEL_JOB = "billing.cancel-replaced";
const KEY = "sk_test_vibekit_replaced";

function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("expected a value");
  return value;
}

const stripe = present(getStripeClient(KEY));
const previousKey = deps.env.STRIPE_SECRET_KEY;
const previousCancel = stripe.subscriptions.cancel;
const previousCreate = stripe.checkout.sessions.create;

const cancelAtStripe = mock((id: string) => Promise.resolve({ id, status: "canceled" }));
const createSession = mock(() => Promise.resolve({ id: "cs_1", url: "https://checkout.stripe.test/1" }));

beforeAll(() => {
  deps.env.STRIPE_SECRET_KEY = KEY;
  stripe.subscriptions.cancel = cancelAtStripe as unknown as typeof stripe.subscriptions.cancel;
  stripe.checkout.sessions.create = createSession as unknown as typeof stripe.checkout.sessions.create;
});
beforeEach(() => {
  cancelAtStripe.mockClear();
  createSession.mockClear();
});
afterAll(() => {
  deps.env.STRIPE_SECRET_KEY = previousKey;
  stripe.subscriptions.cancel = previousCancel;
  stripe.checkout.sessions.create = previousCreate;
});

function addPlan(): string {
  const id = Bun.randomUUIDv7();
  deps.db
    .insert(tables.subscriptionPlan)
    .values({
      id,
      interval: "month",
      name: `Plan ${id}`,
      priceInCents: 1000,
      slug: id,
      stripePriceId: id,
    })
    .run();
  return id;
}

function created(userId: string, planId: string, organizationId?: string) {
  const stripeSubscriptionId = `sub_${Bun.randomUUIDv7()}`;
  const event = {
    id: `evt_${Bun.randomUUIDv7()}`,
    type: "customer.subscription.created",
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: stripeSubscriptionId,
        status: "active",
        metadata: { userId, planId, ...(organizationId ? { organizationId } : {}) },
      },
    },
  };
  return { event: event as unknown as Stripe.Event, stripeSubscriptionId };
}

const deliver = (event: Stripe.Event) =>
  processStripeEvent({ db: deps.db, emails: createEmailService(deps.email, deps.env.origin), stripe }, event);

const cancelJobsFor = (stripeSubscriptionId: string) =>
  deps.db
    .select()
    .from(tables.job)
    .where(and(eq(tables.job.name, CANCEL_JOB), eq(tables.job.dedupeKey, `${CANCEL_JOB}:${stripeSubscriptionId}`)))
    .all();

async function runCancelJob(payload: Record<string, unknown>): Promise<void> {
  const module = present(jobModules(domainJobs).find((candidate) => CANCEL_JOB in candidate.handlers));
  await present(module.handlers[CANCEL_JOB]).run({
    deps,
    jobId: "test",
    payload,
    signal: new AbortController().signal,
  });
}

async function raced() {
  const userId = createUser();
  const planId = addPlan();
  const first = created(userId, planId);
  const second = created(userId, planId);
  await deliver(first.event);
  await deliver(second.event);
  return { first, second };
}

describe("a second paid subscription", () => {
  it("queues the cancellation of the replaced one, once, and no other", async () => {
    const { first, second } = await raced();
    await deliver(second.event);

    expect(cancelJobsFor(first.stripeSubscriptionId)).toHaveLength(1);
    expect(cancelJobsFor(second.stripeSubscriptionId)).toHaveLength(0);
    expect(cancelJobsFor(first.stripeSubscriptionId)[0]?.maxAttempts).toBeGreaterThan(5);
  });

  it("cancels it at Stripe when the job runs", async () => {
    const { first } = await raced();

    await runCancelJob(present(cancelJobsFor(first.stripeSubscriptionId)[0]).payload);

    expect(cancelAtStripe.mock.calls).toEqual([[first.stripeSubscriptionId]]);
  });

  it("fails the job while Stripe is down, so that the queue retries it", async () => {
    const { first } = await raced();
    const { payload } = present(cancelJobsFor(first.stripeSubscriptionId)[0]);
    cancelAtStripe.mockImplementationOnce(() => Promise.reject(new Error("Stripe is down")));

    await expect(runCancelJob(payload)).rejects.toThrow("Stripe is down");
    await runCancelJob(payload);

    expect(cancelAtStripe).toHaveBeenCalledTimes(2);
  });

  it("treats a subscription Stripe no longer has as cancelled", async () => {
    cancelAtStripe.mockImplementationOnce(() =>
      Promise.reject(Object.assign(new Error("No such subscription"), { code: "resource_missing" })),
    );

    await runCancelJob({ stripeSubscriptionId: "sub_gone" });

    expect(cancelAtStripe).toHaveBeenCalledTimes(1);
  });

  it("queues nothing when the replaced subscription was never billed by Stripe", async () => {
    const userId = createUser();
    const planId = addPlan();
    deps.db
      .insert(tables.subscription)
      .values({
        id: Bun.randomUUIDv7(),
        userId,
        planId,
        status: "active",
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 86_400_000),
      })
      .run();
    const before = deps.db.select().from(tables.job).where(eq(tables.job.name, CANCEL_JOB)).all().length;

    await deliver(created(userId, planId).event);

    expect(deps.db.select().from(tables.job).where(eq(tables.job.name, CANCEL_JOB)).all()).toHaveLength(before);
  });
});

describe("checkout with a live Stripe subscription", () => {
  const urls = { successUrl: "/done", cancelUrl: "/back" };

  it.each(["active", "trialing", "past_due", "paused"] as const)("is refused while it is %s", async (status) => {
    const who = person();
    deps.db
      .insert(tables.subscription)
      .values({
        id: Bun.randomUUIDv7(),
        userId: who.id,
        planId: addPlan(),
        status,
        stripeSubscriptionId: `sub_${Bun.randomUUIDv7()}`,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 86_400_000),
      })
      .run();

    const response = await call(who, "POST", "/api/billing/checkout", {
      ...urls,
      planId: addPlan(),
    });

    expect(response.status).toBe(409);
    expect(createSession).not.toHaveBeenCalled();
  });

  it.each(["past_due", "paused"] as const)("shows a %s one, so that it can be cancelled", async (status) => {
    const who = person();
    const org = await createOrg(who);
    for (const organizationId of [null, org.id]) {
      const id = Bun.randomUUIDv7();
      deps.db
        .insert(tables.subscription)
        .values({
          id,
          userId: who.id,
          organizationId,
          planId: addPlan(),
          status,
          stripeSubscriptionId: `sub_${id}`,
          currentPeriodStart: new Date(),
          currentPeriodEnd: new Date(Date.now() + 86_400_000),
        })
        .run();
      const path = organizationId ? `/api/orgs/${organizationId}/billing/subscription` : "/api/billing/subscription";

      const body = (await (await call(who, "GET", path)).json()) as {
        subscription: { id: string } | null;
      };

      expect(body.subscription?.id).toBe(id);
    }
  });
});
