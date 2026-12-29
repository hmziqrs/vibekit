import { createUser, deps, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { afterAll, beforeAll, beforeEach, describe, expect, it, mock, spyOn } from "bun:test";
import { and, eq } from "drizzle-orm";
import type Stripe from "stripe";

import { findActiveApiKey } from "#lib/domains/api-keys/service.server.ts";
import { capSessions } from "#lib/domains/auth/service.server.ts";
import { claimAssembly, releaseAssembly } from "#lib/domains/media/upload-session.server.ts";
import { createApiKey, revokeApiKey, rotateApiKey, RotationPendingError } from "#lib/domains/api-keys/keys.server.ts";
import { reserveAttempt } from "#lib/domains/auth/lockout.server.ts";
import { getStripeClient } from "#lib/domains/billing/stripe.server.ts";
import { processStripeEvent } from "#lib/domains/billing/stripe-events.server.ts";
import * as tables from "#lib/server/db/tables/index.ts";
import { createEmailService } from "#lib/server/email/index.ts";
import { call, createOrg, person } from "#root/tests/http/orgs-client.ts";

const KEY = "sk_test_vibekit_release";

function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("expected a value");
  return value;
}

const stripe = present(getStripeClient(KEY));
const sessions = stripe.checkout.sessions;
const previousKey = deps.env.STRIPE_SECRET_KEY;
const previous = { create: sessions.create, retrieve: sessions.retrieve, expire: sessions.expire };
let opened = 0;
const create = mock(() => Promise.resolve({ id: `cs_${++opened}`, url: "https://checkout.stripe.test/s" }));
const retrieve = mock((id: string) => Promise.resolve({ id, status: "open", subscription: null as string | null }));
const expire = mock((id: string) => Promise.resolve({ id }));

beforeAll(() => {
  deps.env.STRIPE_SECRET_KEY = KEY;
  sessions.create = create as unknown as typeof sessions.create;
  sessions.retrieve = retrieve as unknown as typeof sessions.retrieve;
  sessions.expire = expire as unknown as typeof sessions.expire;
});
beforeEach(() => {
  create.mockClear();
  expire.mockClear();
});
afterAll(() => {
  deps.env.STRIPE_SECRET_KEY = previousKey;
  Object.assign(sessions, previous);
});

function addPlan(): string {
  const id = Bun.randomUUIDv7();
  deps.db
    .insert(tables.subscriptionPlan)
    .values({ id, interval: "month", name: id, priceInCents: 1000, slug: id, stripePriceId: id })
    .run();
  return id;
}

const urls = { successUrl: "/done", cancelUrl: "/back" };

describe("a second checkout", () => {
  it("expires the session that is still open", async () => {
    const who = person();
    await call(who, "POST", "/api/billing/checkout", { ...urls, planId: addPlan() });
    const firstId = `cs_${opened}`;

    const response = await call(who, "POST", "/api/billing/checkout", { ...urls, planId: addPlan() });

    expect(response.status).toBe(200);
    expect(expire.mock.calls).toEqual([[firstId]]);
  });

  it("is refused while the last payment has no subscription yet", async () => {
    const who = person();
    await call(who, "POST", "/api/billing/checkout", { ...urls, planId: addPlan() });
    retrieve.mockImplementationOnce((id) => Promise.resolve({ id, status: "complete", subscription: "sub_new" }));
    create.mockClear();

    const response = await call(who, "POST", "/api/billing/checkout", { ...urls, planId: addPlan() });

    expect(response.status).toBe(409);
    expect(create).not.toHaveBeenCalled();
  });
});

function event(type: string, id: string, object: Record<string, unknown>, at: number): Stripe.Event {
  return { id: `evt_${Bun.randomUUIDv7()}`, type, created: at, data: { object: { id, ...object } } } as never;
}

const deliver = (value: Stripe.Event) =>
  processStripeEvent({ db: deps.db, emails: createEmailService(deps.email, deps.env.origin), stripe }, value);

const statusOf = (id: string) =>
  deps.db.select().from(tables.subscription).where(eq(tables.subscription.stripeSubscriptionId, id)).get()?.status;

describe("stripe events out of order", () => {
  it("keeps a subscription ended when its deletion arrives first", async () => {
    const metadata = { userId: createUser(), planId: addPlan() };
    const id = `sub_${Bun.randomUUIDv7()}`;

    await deliver(event("customer.subscription.deleted", id, { metadata, status: "canceled" }, 200));
    await deliver(event("customer.subscription.created", id, { metadata, status: "active" }, 100));

    expect(statusOf(id)).toBe("canceled");
  });

  it("does not let an older subscription replace a newer one", async () => {
    const metadata = { userId: createUser(), planId: addPlan() };
    const newer = `sub_${Bun.randomUUIDv7()}`;
    const older = `sub_${Bun.randomUUIDv7()}`;

    await deliver(event("customer.subscription.created", newer, { metadata, status: "active", created: 200 }, 200));
    await deliver(event("customer.subscription.created", older, { metadata, status: "active", created: 100 }, 100));

    expect([statusOf(newer), statusOf(older)]).toEqual(["active", "canceled"]);
  });
});

describe("api key rotation", () => {
  async function made() {
    const userId = createUser();
    const key = await createApiKey(deps.db, userId, { name: "k", scopes: ["read:items"] });
    return { userId, ...key };
  }

  it("is refused until the last rotated key has been used", async () => {
    const { userId, id } = await made();
    await rotateApiKey(deps.db, id, userId);
    await expect(rotateApiKey(deps.db, id, userId)).rejects.toThrow(RotationPendingError);
  });

  it("revoking ends both keys", async () => {
    const { userId, id, key } = await made();
    const rotated = await rotateApiKey(deps.db, id, userId);
    await revokeApiKey(deps.db, id, userId);

    expect(await findActiveApiKey(deps.db, key)).toBeNull();
    expect(await findActiveApiKey(deps.db, present(rotated).key)).toBeNull();
  });
});

describe("parallel work", () => {
  it("lets only five guesses through before the password is checked", () => {
    const email = `${Bun.randomUUIDv7()}@example.com`;
    const reserved = Array.from({ length: 8 }, () => reserveAttempt(deps.db, email));
    expect(reserved.filter((entry) => !entry.lockedUntil)).toHaveLength(5);
  });

  it("gives one completion the assembly of an upload", () => {
    const id = Bun.randomUUIDv7();
    deps.db
      .insert(tables.uploadSession)
      .values({
        id,
        userId: createUser(),
        fileName: "a.png",
        fileSize: 1,
        fileType: "image/png",
        chunkSize: 1,
        totalChunks: 1,
        status: "complete",
        expiresAt: new Date(Date.now() + 60_000),
      })
      .run();

    expect([claimAssembly(deps.db, id), claimAssembly(deps.db, id)]).toEqual([true, false]);
    releaseAssembly(deps.db, id);
    expect(claimAssembly(deps.db, id)).toBe(true);
  });

  it("keeps the newest five sessions", () => {
    const userId = createUser();
    const ids = Array.from({ length: 7 }, (_, index) => {
      const id = Bun.randomUUIDv7();
      deps.db
        .insert(tables.session)
        .values({
          id,
          token: id,
          userId,
          createdAt: new Date(1000 * (index + 1)),
          expiresAt: new Date(Date.now() + 60_000),
          updatedAt: new Date(),
        })
        .run();
      return id;
    });

    capSessions(deps.db, userId);

    const left = deps.db.select().from(tables.session).where(eq(tables.session.userId, userId)).all();
    expect(left.map((row) => row.id).toSorted()).toEqual(ids.slice(2).toSorted());
  });
});

describe("notifications", () => {
  it("marks only what was listed, and ignores archived rows in the count", async () => {
    const who = person();
    const add = (createdAt: Date, archivedAt: Date | null = null) =>
      deps.db
        .insert(tables.notification)
        .values({ id: Bun.randomUUIDv7(), userId: who.id, title: "t", type: "info", createdAt, archivedAt })
        .run();
    add(new Date(1000));
    add(new Date(3000));
    add(new Date(1000), new Date());

    await call(who, "PATCH", "/api/notifications/read-all", { before: new Date(2000).toISOString() });
    const count = await call(who, "GET", "/api/notifications/unread-count");

    expect(await count.json()).toEqual({ count: 1 });
  });
});

describe("refunds", () => {
  it("leaves the invoice refunding when Stripe's answer is lost, and back to paid when refused", async () => {
    const adminId = createUser({ role: "admin", twoFactorEnabled: true });
    const admin = { id: adminId, cookie: sessionCookie(adminId) };
    const list = spyOn(stripe.invoicePayments, "list");
    const refund = spyOn(stripe.refunds, "create");
    list.mockImplementation((() => Promise.resolve({ data: [{ payment: { payment_intent: "pi_1" } }] })) as never);
    const invoiceId = Bun.randomUUIDv7();
    deps.db
      .insert(tables.invoice)
      .values({ id: invoiceId, amountInCents: 500, status: "paid", stripeInvoiceId: invoiceId, userId: admin.id })
      .run();
    const send = () => call(admin, "POST", "/api/admin/billing/refund", { invoiceId, amountInCents: 100 });
    const status = () =>
      deps.db
        .select()
        .from(tables.invoice)
        .where(and(eq(tables.invoice.id, invoiceId)))
        .get()?.status;

    refund.mockImplementationOnce(() => Promise.reject({ type: "StripeConnectionError" }));
    await send();
    expect(status()).toBe("refunding");

    refund.mockImplementationOnce(() => Promise.reject({ type: "StripeInvalidRequestError" }));
    await send();
    expect(status()).toBe("paid");

    list.mockRestore();
    refund.mockRestore();
  });
});

describe("organization invitations", () => {
  it("cannot be revoked after they are accepted", async () => {
    const who = person();
    const org = await createOrg(who);
    const id = Bun.randomUUIDv7();
    deps.db
      .insert(tables.organizationInvitation)
      .values({
        id,
        organizationId: org.id,
        email: "joined@example.com",
        role: "member",
        token: id,
        invitedBy: who.id,
        acceptedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      })
      .run();

    const response = await call(who, "DELETE", `/api/orgs/${org.id}/invitations/${id}`);

    expect(response.status).toBe(409);
  });
});
