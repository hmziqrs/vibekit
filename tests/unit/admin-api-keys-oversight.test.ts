import { beforeAll, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { listAllApiKeys, revokeAnyApiKey } from "#lib/domains/api-keys/service.server.ts";
import { listPaymentMethods, setDefaultPaymentMethod, type Billing } from "#lib/domains/billing/service.server.ts";
import { paymentMethodIdSchema } from "#lib/domains/billing/contract.ts";
import * as tables from "#lib/server/db/tables/index.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { serverRenderer, type ServerRender } from "#root/tests/helpers/ssr.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

function addUser(db: Billing["db"], id: string) {
  db.insert(tables.user)
    .values({ id, name: id, email: `${id}@example.com` })
    .run();
  return id;
}

function addKey(db: Billing["db"], id: string, fields: Partial<typeof tables.apiKey.$inferInsert> = {}) {
  db.insert(tables.apiKey)
    .values({
      id,
      userId: "owner",
      name: id,
      keyHash: `hash-${id}`,
      keyPrefix: "vk_live_abcd",
      scopes: ["read"],
      ...fields,
    })
    .run();
}

function keys() {
  const db = createTestDb();
  addUser(db, "owner");
  addKey(db, "live");
  addKey(db, "gone", { revokedAt: new Date() });
  return db;
}

const everything = { limit: 100, offset: 0 };

describe("admin API key listing", () => {
  it("shows each key with its owner", () => {
    const [first] = listAllApiKeys(keys(), { ...everything, search: "live" }).keys;
    expect(first).toMatchObject({ userEmail: "owner@example.com", userName: "owner", keyPrefix: "vk_live_abcd" });
  });

  it("exposes the usage and lifetime fields but never the hash", () => {
    const [first] = listAllApiKeys(keys(), everything).keys;
    const columns = Object.keys(first ?? {});
    for (const column of ["id", "name", "scopes", "rateLimit", "requestCount", "expiresAt", "revokedAt"]) {
      expect(columns).toContain(column);
    }
    expect(columns).toContain("lastUsedAt");
    expect(columns).toContain("createdAt");
    expect(columns).not.toContain("keyHash");
  });

  it("lists keys without a revocation date as active", () => {
    expect(listAllApiKeys(keys(), { ...everything, status: "active" }).keys.map((key) => key.id)).toEqual(["live"]);
  });

  it("lists keys with a revocation date as revoked", () => {
    const db = keys();
    revokeAnyApiKey(db, "live");
    expect(listAllApiKeys(db, { ...everything, status: "revoked" }).total).toBe(2);
  });

  it("returns a page at the requested offset", () => {
    const db = keys();
    expect(parsePagination({ page: "1" }).offset).toBe(0);
    expect(parsePagination({ page: "2" }).offset).toBe(20);
    const second = listAllApiKeys(db, { limit: 1, offset: 1 });
    expect(second.keys).toHaveLength(1);
    expect(second.total).toBe(2);
  });

  it("counts every match, so the page count is right", () => {
    const db = keys();
    for (let index = 0; index < 43; index++) addKey(db, `extra-${index}`);
    const { total } = listAllApiKeys(db, { limit: 20, offset: 0 });
    expect(Math.ceil(total / parsePagination({}).limit)).toBe(3);
  });

  it("clamps the page size between 1 and 100", () => {
    expect(parsePagination({ limit: "0" }).limit).toBe(1);
    expect(parsePagination({ limit: "200" }).limit).toBe(100);
    expect(parsePagination({ limit: "50" }).limit).toBe(50);
  });

  it("clamps the page to at least 1", () => {
    expect(parsePagination({ page: "0" }).page).toBe(1);
    expect(parsePagination({ page: "-1" }).page).toBe(1);
    expect(parsePagination({ page: "3" }).page).toBe(3);
  });
});

function methods() {
  const db = createTestDb();
  addUser(db, "owner");
  addUser(db, "other");
  for (const [id, userId, isDefault] of [
    ["1", "owner", true],
    ["2", "owner", false],
    ["3", "owner", false],
    ["4", "other", true],
  ] as const) {
    db.insert(tables.paymentMethod)
      .values({ id, userId, isDefault, stripePaymentMethodId: `pm_${id}`, type: "card", brand: "visa", last4: "4242" })
      .run();
  }
  return db;
}

describe("payment methods", () => {
  let billingPage: ServerRender;

  beforeAll(async () => {
    billingPage = await serverRenderer("#src/routes/(app)/app/settings/billing/+page.svelte");
  }, 60_000);

  it("stores one row per method, owned by a user", () => {
    const rows = methods().select().from(tables.paymentMethod).where(eq(tables.paymentMethod.userId, "owner")).all();
    expect(rows).toHaveLength(3);
  });

  it("returns the card details and default flag", () => {
    const [first] = listPaymentMethods(methods(), "owner");
    expect(first).toMatchObject({ brand: "visa", last4: "4242", expiryMonth: null, expiryYear: null });
    expect(Object.keys(first ?? {})).toContain("isDefault");
  });

  it("unsets the current default when another is chosen", async () => {
    const db = methods();
    await setDefaultPaymentMethod(
      { db, env: { origin: "http://localhost:3000", STRIPE_SECRET_KEY: undefined } },
      "owner",
      "3",
    );
    const defaults = db.select().from(tables.paymentMethod).where(eq(tables.paymentMethod.isDefault, true)).all();
    expect(defaults.map((row) => row.id).toSorted()).toEqual(["3", "4"]);
  });

  it("requires a payment method id", () => {
    expect(paymentMethodIdSchema.safeParse({}).success).toBe(false);
    expect(paymentMethodIdSchema.safeParse({ paymentMethodId: "pm_123" }).success).toBe(true);
  });

  it("shows the card brand capitalised, or a generic card label", () => {
    const rows = ["visa", "mastercard", null, "amex"].map((brand, index) => ({
      id: String(index),
      brand,
      last4: "4242",
      isDefault: false,
      expiryMonth: null,
      expiryYear: null,
    }));
    const html = billingPage({ queries: [[["billing", "payment-methods"], rows]] });
    for (const label of ["Visa", "Mastercard", "Card", "Amex"]) expect(html).toContain(`>${label}</span>`);
  });

  it("lists only the signed-in user's methods", () => {
    expect(listPaymentMethods(methods(), "other").map((row) => row.id)).toEqual(["4"]);
  });
});
