import { createUser, deps, loadModules, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { afterAll, beforeAll, describe, expect, it, mock } from "bun:test";
import { eq } from "drizzle-orm";

import { getStripeClient } from "#lib/domains/billing/stripe.server.ts";
import * as tables from "#lib/server/db/tables/index.ts";
import type { DomainJobModule } from "#lib/server/http/route-modules.server.ts";
import { runCleanup } from "#lib/domains/system/cleanup.server.ts";
import { call, createOrg, person, type Person } from "#root/tests/http/orgs-client.ts";

const { jobModules } = await import("#src/jobs.server.ts");
const domainJobs = await loadModules<DomainJobModule>("src/lib/domains/*/jobs.server.ts");

const LAPSE_JOB = "billing.end-lapsed";
const DAY_MS = 86_400_000;
const KEY = "sk_test_vibekit_lapse";

function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("expected a value");
  return value;
}

const stripe = present(getStripeClient(KEY));
const previousKey = deps.env.STRIPE_SECRET_KEY;
const previousUpdate = stripe.subscriptions.update;

beforeAll(() => {
  deps.env.STRIPE_SECRET_KEY = KEY;
  stripe.subscriptions.update = mock(() =>
    Promise.resolve({ cancel_at_period_end: true }),
  ) as unknown as typeof stripe.subscriptions.update;
});
afterAll(() => {
  deps.env.STRIPE_SECRET_KEY = previousKey;
  stripe.subscriptions.update = previousUpdate;
});

const adminId = createUser({ role: "admin", twoFactorEnabled: true });
const admin = { cookie: sessionCookie(adminId) };

const fromNow = (days: number) => new Date(Date.now() + days * DAY_MS);

function addPlan(priceInCents = 1000): string {
  const id = Bun.randomUUIDv7();
  deps.db
    .insert(tables.subscriptionPlan)
    .values({ id, interval: "month", name: `Plan ${id}`, priceInCents, slug: id })
    .run();
  return id;
}

type Row = Partial<typeof tables.subscription.$inferInsert>;

function addSubscription(values: Row): string {
  const id = Bun.randomUUIDv7();
  deps.db
    .insert(tables.subscription)
    .values({
      id,
      planId: values.planId ?? addPlan(),
      status: "active",
      currentPeriodStart: fromNow(-30),
      currentPeriodEnd: fromNow(10),
      ...values,
    })
    .run();
  return id;
}

const billedByStripe = () => ({ stripeSubscriptionId: `sub_${Bun.randomUUIDv7()}` });

const stored = (id: string) =>
  present(deps.db.select().from(tables.subscription).where(eq(tables.subscription.id, id)).get());

async function orgWith(values: Row) {
  const owner = person();
  const org = await createOrg(owner);
  const subscriptionId = addSubscription({ organizationId: org.id, userId: owner.id, ...values });
  return { owner, orgId: org.id, subscriptionId };
}

const remove = ({ owner, orgId }: { owner: Person; orgId: string }) => call(owner, "DELETE", `/api/orgs/${orgId}`);

async function runLapseJob(): Promise<void> {
  const module = present(jobModules(domainJobs).find((candidate) => LAPSE_JOB in candidate.handlers));
  const handler = present(module.handlers[LAPSE_JOB]);
  await handler.run({ deps, jobId: "test", payload: {}, signal: new AbortController().signal });
}

interface Overview {
  activeSubscriptions: number;
  arr: number;
  churnedLast30Days: number;
  mrr: number;
}

async function overview(): Promise<Overview> {
  const response = await call(admin, "GET", "/api/admin/billing/overview");
  expect(response.status).toBe(200);
  return (await response.json()) as Overview;
}

describe("deleting an organization", () => {
  it("succeeds as soon as a non-Stripe subscription is cancelled", async () => {
    const billed = await orgWith({});
    expect((await call(billed.owner, "POST", `/api/orgs/${billed.orgId}/billing/cancel`)).status).toBe(200);

    expect((await remove(billed)).status).toBe(204);
  });

  it("succeeds after a cancelled non-Stripe subscription has lapsed", async () => {
    const billed = await orgWith({ canceledAt: fromNow(-40), currentPeriodEnd: fromNow(-1) });

    expect((await remove(billed)).status).toBe(204);
  });

  it("succeeds once Stripe has ended the subscription", async () => {
    const billed = await orgWith({ ...billedByStripe(), canceledAt: fromNow(-1), status: "canceled" });

    expect((await remove(billed)).status).toBe(204);
  });

  it("is refused while a non-Stripe subscription is active and not cancelled", async () => {
    expect((await remove(await orgWith({}))).status).toBe(400);
  });

  it.each([
    ["active", { status: "active" }],
    ["past due", { status: "past_due" }],
    ["paused", { status: "paused" }],
    ["cancelling at period end", { canceledAt: fromNow(-1) }],
    ["past its period with no word from Stripe", { canceledAt: fromNow(-40), currentPeriodEnd: fromNow(-1) }],
  ] as const)("is refused while a Stripe subscription is %s", async (_label, values) => {
    expect((await remove(await orgWith({ ...billedByStripe(), ...values }))).status).toBe(400);
  });

  it("can cancel a past due Stripe subscription, and then says when to delete", async () => {
    const billed = await orgWith({ ...billedByStripe(), status: "past_due" });

    expect((await call(billed.owner, "POST", `/api/orgs/${billed.orgId}/billing/cancel`)).status).toBe(200);
    const refused = await remove(billed);

    expect(refused.status).toBe(400);
    const { error } = (await refused.json()) as { error: { message: string } };
    expect(error.message).toContain("Stripe has not ended it yet");
  });
});

describe(`the ${LAPSE_JOB} job`, () => {
  it("is scheduled", () => {
    const schedules = jobModules(domainJobs).flatMap((module) => module.schedules ?? []);

    expect(schedules.map((schedule) => schedule.name)).toContain(LAPSE_JOB);
  });

  it("cancels only lapsed cancelled non-Stripe subscriptions, dated at the period end", async () => {
    const periodEnd = fromNow(-1);
    const userId = () => createUser();
    const lapsed = addSubscription({ userId: userId(), canceledAt: fromNow(-40), currentPeriodEnd: periodEnd });
    const untouched = [
      addSubscription({ userId: userId(), canceledAt: fromNow(-1) }),
      addSubscription({ userId: userId(), currentPeriodEnd: periodEnd }),
      addSubscription({
        userId: userId(),
        ...billedByStripe(),
        canceledAt: fromNow(-40),
        currentPeriodEnd: periodEnd,
      }),
    ];

    await runLapseJob();

    expect(stored(lapsed)).toMatchObject({ status: "canceled", canceledAt: periodEnd });
    expect(untouched.map((id) => stored(id).status)).toEqual(["active", "active", "active"]);
  });

  it("moves a lapsed subscription out of revenue and into churn", async () => {
    await runLapseJob();
    const planId = addPlan(1500);
    addSubscription({ userId: createUser(), planId, canceledAt: fromNow(-60), currentPeriodEnd: fromNow(-1) });
    const before = await overview();

    await runLapseJob();
    const after = await overview();

    expect(after.activeSubscriptions).toBe(before.activeSubscriptions - 1);
    expect(after.mrr).toBe(before.mrr - 1500);
    expect(after.arr).toBe(before.arr - 1500 * 12);
    expect(after.churnedLast30Days).toBe(before.churnedLast30Days + 1);
  });
});

describe("cleanup of deleted organizations", () => {
  const longAgo = () => fromNow(-60);
  const softDelete = (orgId: string) =>
    deps.db.update(tables.organization).set({ deletedAt: longAgo() }).where(eq(tables.organization.id, orgId)).run();
  const exists = (orgId: string) =>
    deps.db.select().from(tables.organization).where(eq(tables.organization.id, orgId)).get() !== undefined;

  it("purges those nothing can bill and keeps those Stripe still can", async () => {
    const cancelled = await orgWith({ canceledAt: fromNow(-40), currentPeriodEnd: fromNow(-1) });
    const pastDue = await orgWith({ ...billedByStripe(), status: "past_due" });
    softDelete(cancelled.orgId);
    softDelete(pastDue.orgId);

    await runCleanup(deps.db);

    expect(exists(cancelled.orgId)).toBe(false);
    expect(exists(pastDue.orgId)).toBe(true);
  });
});
