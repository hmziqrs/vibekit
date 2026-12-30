import { deps } from "#root/tests/http/gateway-harness.ts";
import { call, person } from "#root/tests/http/orgs-client.ts";
import { afterAll, beforeAll, describe, expect, it, mock, spyOn } from "bun:test";
import type { Database } from "bun:sqlite";
import { eq } from "drizzle-orm";
import type Stripe from "stripe";

import { getStripeClient } from "#lib/domains/billing/stripe.server.ts";
import { processStripeEvent } from "#lib/domains/billing/stripe-events.server.ts";
import * as tables from "#lib/server/db/tables/index.ts";
import { createEmailService } from "#lib/server/email/index.ts";
import type { MailMessage } from "#lib/server/services/types.ts";

const KEY = "sk_test_vibekit_fixes";
const stripe = getStripeClient(KEY) as Stripe;
const previousKey = deps.env.STRIPE_SECRET_KEY;
const create = mock((_params: Stripe.Checkout.SessionCreateParams) =>
  Promise.resolve({ id: `cs_${Bun.randomUUIDv7()}`, url: "https://checkout.stripe.test/s" }),
);
const sessions = spyOn(stripe.checkout.sessions, "create").mockImplementation(create as never);

beforeAll(() => {
  deps.env.STRIPE_SECRET_KEY = KEY;
});
afterAll(() => {
  deps.env.STRIPE_SECRET_KEY = previousKey;
  sessions.mockRestore();
});

function addPlan(): string {
  const id = Bun.randomUUIDv7();
  deps.db
    .insert(tables.subscriptionPlan)
    .values({ id, interval: "month", name: id, priceInCents: 1000, slug: id, stripePriceId: id })
    .run();
  return id;
}

const checkout = (who: ReturnType<typeof person>) =>
  call(who, "POST", "/api/billing/checkout", { successUrl: "/done", cancelUrl: "/back", planId: addPlan() });

describe("a redeemed coupon", () => {
  it("is applied as a discount at the next checkout", async () => {
    const who = person();
    deps.db
      .insert(tables.coupon)
      .values({ code: "HALFOFF", name: "Half off", percentOff: 50, stripeCouponId: "co_half" })
      .run();
    create.mockClear();

    expect((await call(who, "POST", "/api/billing/coupons/redeem", { code: "HALFOFF" })).status).toBe(200);
    expect((await checkout(who)).status).toBe(200);

    expect(create.mock.calls[0]?.[0].discounts).toEqual([{ coupon: "co_half" }]);
  });

  it("adds no discount for a user who redeemed nothing", async () => {
    create.mockClear();

    await checkout(person());

    expect(create.mock.calls[0]?.[0].discounts).toBeUndefined();
  });
});

const sqlite = (deps.db as unknown as { $client: Database }).$client;

const mailsTo = (email: string) =>
  deps.db
    .select()
    .from(tables.job)
    .where(eq(tables.job.name, "email.send"))
    .all()
    .filter((row) => row.payload["to"] === email);

describe("a billing mail", () => {
  it("is queued inside the transaction that records its event", async () => {
    const who = person();
    const planId = addPlan();
    const send = deps.email.send.bind(deps.email);
    const insideTransaction: boolean[] = [];
    const emails = createEmailService(
      {
        send: (message: MailMessage) => {
          insideTransaction.push(sqlite.inTransaction);
          return send(message);
        },
      },
      deps.env.origin,
    );
    const id = `sub_${Bun.randomUUIDv7()}`;
    const metadata = { userId: who.id, planId };
    const deliver = (type: string, status: string, at: number) =>
      processStripeEvent({ db: deps.db, emails, stripe }, {
        id: `evt_${Bun.randomUUIDv7()}`,
        type,
        created: at,
        data: { object: { id, metadata, status } },
      } as never);

    await deliver("customer.subscription.created", "active", 100);
    await deliver("customer.subscription.deleted", "canceled", 200);

    expect(insideTransaction).toEqual([true]);
    expect(mailsTo(who.email)).toHaveLength(1);
  });
});
