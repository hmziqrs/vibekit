import { describe, expect, it, mock } from "bun:test";
import { eq } from "drizzle-orm";
import type Stripe from "stripe";

import { createStripeCoupon, StripeApiError } from "#lib/domains/billing/stripe.server.ts";
import {
  createCoupon,
  getCouponByCode,
  getCouponById,
  listCoupons,
  redeemCoupon,
  updateCoupon,
  validateCouponForRedemption,
} from "#lib/domains/billing/subscriptions.server.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { coupon, couponRedemption, user } from "#lib/server/db/tables/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

type CouponRow = typeof coupon.$inferInsert;

function setup(values: Partial<CouponRow> = {}): Db {
  const db = createTestDb();
  db.insert(user)
    .values([
      { id: "user-1", name: "A", email: "a@example.com" },
      { id: "user-2", name: "B", email: "b@example.com" },
    ])
    .run();
  db.insert(coupon)
    .values({ id: "c-1", code: "SAVE20", name: "Save 20%", percentOff: 20, ...values })
    .run();
  return db;
}

const row = (db: Db) => db.select().from(coupon).where(eq(coupon.id, "c-1")).get();
const redemptions = (db: Db) => db.select().from(couponRedemption).all();

describe("coupon lookups", () => {
  it("looks up a coupon by code in any case", async () => {
    expect(await getCouponByCode(setup(), "save20")).toMatchObject({ id: "c-1", code: "SAVE20" });
  });

  it("returns a coupon by id", async () => {
    expect(await getCouponById(setup(), "c-1")).toMatchObject({ name: "Save 20%" });
  });

  it("returns undefined for an unknown id", async () => {
    expect(await getCouponById(setup(), "nonexistent")).toBeUndefined();
  });

  it("lists coupons newest first", async () => {
    const db = setup({ createdAt: new Date(1000) });
    db.insert(coupon)
      .values({ id: "c-2", code: "NEW", name: "New", percentOff: 5, createdAt: new Date(2000) })
      .run();
    expect((await listCoupons(db)).map((entry) => entry.id)).toEqual(["c-2", "c-1"]);
  });
});

describe("createCoupon", () => {
  it("creates a coupon with defaults", async () => {
    const created = await createCoupon(createTestDb(), { code: "save20", name: "Save 20%", percentOff: 20 });
    expect(created).toMatchObject({
      active: true,
      currency: "usd",
      duration: "once",
      maxRedemptions: null,
      percentOff: 20,
      stripeCouponId: null,
    });
  });

  it("uppercases the coupon code", async () => {
    const created = await createCoupon(createTestDb(), { code: "lowercase", name: "Test", percentOff: 10 });
    expect(created?.code).toBe("LOWERCASE");
  });

  it("stores the Stripe coupon id", async () => {
    const created = await createCoupon(createTestDb(), {
      code: "STR1PE",
      name: "Stripe Coupon",
      percentOff: 15,
      stripeCouponId: "co_stripe_123",
    });
    expect(created?.stripeCouponId).toBe("co_stripe_123");
  });
});

describe("updateCoupon", () => {
  it("updates active and name", async () => {
    expect(await updateCoupon(setup(), "c-1", { active: false, name: "Updated" })).toMatchObject({
      active: false,
      name: "Updated",
    });
  });

  it("changes only the fields given", async () => {
    expect(await updateCoupon(setup(), "c-1", { name: "New Name" })).toMatchObject({
      active: true,
      name: "New Name",
    });
  });
});

describe("validateCouponForRedemption", () => {
  it("accepts an active coupon that has not expired", async () => {
    expect(await validateCouponForRedemption(setup(), "SAVE20")).toMatchObject({ valid: true, coupon: { id: "c-1" } });
  });

  it.each([
    ["a missing coupon", {}, "INVALID", "Coupon not found"],
    ["an inactive coupon", { active: false }, "SAVE20", "Coupon is inactive"],
    ["an invalid coupon", { valid: false }, "SAVE20", "Coupon is no longer valid"],
    ["an expired coupon", { redeemBy: new Date(1000) }, "SAVE20", "Coupon has expired"],
    ["a used up coupon", { maxRedemptions: 10, timesRedeemed: 10 }, "SAVE20", "Coupon has reached max redemptions"],
  ] as const)("rejects %s", async (_label, values, code, error) => {
    expect(await validateCouponForRedemption(setup(values), code)).toEqual({ valid: false, error });
  });

  it("allows a coupon under its maximum", async () => {
    const db = setup({ maxRedemptions: 10, timesRedeemed: 5 });
    expect((await validateCouponForRedemption(db, "SAVE20")).valid).toBe(true);
  });
});

describe("redeemCoupon", () => {
  it("returns the validation error", async () => {
    const db = setup();
    expect(await redeemCoupon(db, "INVALID", "user-1")).toEqual({ redeemed: false, error: "Coupon not found" });
    expect(redemptions(db)).toEqual([]);
  });

  it("counts a redemption of an unlimited coupon", async () => {
    const db = setup();
    expect((await redeemCoupon(db, "SAVE20", "user-1")).redeemed).toBe(true);
    expect(row(db)?.timesRedeemed).toBe(1);
  });

  it("counts a redemption of a limited coupon", async () => {
    const db = setup({ maxRedemptions: 10, timesRedeemed: 5 });
    expect((await redeemCoupon(db, "SAVE20", "user-1")).redeemed).toBe(true);
    expect(row(db)?.timesRedeemed).toBe(6);
  });

  it("gives the last redemption to one of two users who ask at once", async () => {
    const db = setup({ maxRedemptions: 1 });
    const results = await Promise.all([redeemCoupon(db, "SAVE20", "user-1"), redeemCoupon(db, "SAVE20", "user-2")]);
    expect(results.map((result) => result.redeemed)).toEqual([true, false]);
    expect(results[1]?.error).toBe("Coupon has reached max redemptions");
    expect(row(db)?.timesRedeemed).toBe(1);
    expect(redemptions(db)).toHaveLength(1);
  });
});

const stripeWith = (create: unknown) => ({ coupons: { create } }) as unknown as Stripe;

describe("createStripeCoupon", () => {
  it("calls stripe.coupons.create with correct params", async () => {
    const mockCreate = mock().mockResolvedValue({ id: "co_123" });

    const result = await createStripeCoupon(stripeWith(mockCreate), {
      duration: "forever",
      name: "Summer Sale",
      percentOff: 25,
    });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        duration: "forever",
        name: "Summer Sale",
        percent_off: 25,
      }),
      undefined,
    );
    expect(result.stripeCouponId).toBe("co_123");
  });

  it("passes idempotency key when provided", async () => {
    const mockCreate = mock().mockResolvedValue({ id: "co_456" });

    await createStripeCoupon(stripeWith(mockCreate), {
      idempotencyKey: "coupon-unique-key",
      name: "Test",
      percentOff: 10,
    });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ idempotencyKey: "coupon-unique-key" }),
    );
  });

  it("wraps errors in StripeApiError", async () => {
    const mockCreate = mock().mockRejectedValue(new Error("Stripe error"));

    await expect(createStripeCoupon(stripeWith(mockCreate), { name: "Test", percentOff: 10 })).rejects.toThrow(
      StripeApiError,
    );
  });

  it("defaults duration to once", async () => {
    const mockCreate = mock().mockResolvedValue({ id: "co_789" });

    await createStripeCoupon(stripeWith(mockCreate), { name: "Test", percentOff: 10 });

    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ duration: "once" }), undefined);
  });
});
