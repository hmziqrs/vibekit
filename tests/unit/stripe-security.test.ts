import { describe, expect, it, mock } from "bun:test";

describe("StripeApiError", () => {
  it("wraps original error as cause", async () => {
    const { StripeApiError } = await import("#lib/server/billing/stripe.ts");
    const original = new Error("API connection timeout");
    const err = new StripeApiError("Failed to create checkout session", original);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("StripeApiError");
    expect(err.message).toBe("Failed to create checkout session");
    expect(err.cause).toBe(original);
  });
});

describe("URL validation helpers", () => {
  describe("isSafeRedirectUrl", () => {
    it("accepts relative paths", async () => {
      const { isSafeRedirectUrl } = await import("#lib/server/billing/stripe.ts");
      expect(isSafeRedirectUrl("/app/billing")).toBe(true);
      expect(isSafeRedirectUrl("/settings")).toBe(true);
    });

    it("rejects protocol-relative URLs", async () => {
      const { isSafeRedirectUrl } = await import("#lib/server/billing/stripe.ts");
      expect(isSafeRedirectUrl("//evil.com")).toBe(false);
      expect(isSafeRedirectUrl("//evil.com/steal-cookies")).toBe(false);
    });

    it("rejects absolute URLs", async () => {
      const { isSafeRedirectUrl } = await import("#lib/server/billing/stripe.ts");
      expect(isSafeRedirectUrl("https://evil.com")).toBe(false);
      expect(isSafeRedirectUrl("http://localhost:3000")).toBe(false);
    });

    it("rejects javascript: URLs", async () => {
      const { isSafeRedirectUrl } = await import("#lib/server/billing/stripe.ts");
      expect(isSafeRedirectUrl("javascript:alert(1)")).toBe(false);
    });
  });

  describe("isSameOrigin", () => {
    it("accepts same-origin absolute URLs", async () => {
      const { isSameOrigin } = await import("#lib/server/billing/stripe.ts");
      expect(isSameOrigin("https://app.example.com/billing", "https://app.example.com")).toBe(true);
    });

    it("rejects different-origin URLs", async () => {
      const { isSameOrigin } = await import("#lib/server/billing/stripe.ts");
      expect(isSameOrigin("https://evil.com/callback", "https://app.example.com")).toBe(false);
    });

    it("handles relative URLs by resolving against origin", async () => {
      const { isSameOrigin } = await import("#lib/server/billing/stripe.ts");
      expect(isSameOrigin("/billing/success", "https://app.example.com")).toBe(true);
    });

    it("handles relative URLs as same-origin by resolving", async () => {
      const { isSameOrigin } = await import("#lib/server/billing/stripe.ts");
      expect(isSameOrigin("not-a-url", "https://app.example.com")).toBe(true);
    });

    it("rejects empty string with no origin", async () => {
      const { isSameOrigin } = await import("#lib/server/billing/stripe.ts");
      expect(isSameOrigin("", "")).toBe(false);
    });
  });
});

describe("Stripe API error handling", () => {
  function createMockStripe(method: string, impl: () => never) {
    const fn = mock().mockImplementation(impl);
    return {
      billingPortal: { sessions: { create: method === "portal" ? fn : mock() } },
      checkout: { sessions: { create: method === "checkout" ? fn : mock() } },
      coupons: { create: method === "coupon" ? fn : mock() } as never,
      customers: { create: method === "customer" ? fn : mock() } as never,
      paymentMethods: { list: method === "paymentMethods" ? fn : mock() } as never,
      webhooks: {
        constructEvent: method === "webhook" ? fn : mock(),
      },
    };
  }

  it("wraps checkout session errors in StripeApiError", async () => {
    const { createCheckoutSession, StripeApiError } = await import("#lib/server/billing/stripe.ts");
    const stripeMock = createMockStripe("checkout", () => {
      throw new Error("Stripe API timeout");
    });

    await expect(
      createCheckoutSession(stripeMock as never, {
        cancelUrl: "/cancel",
        successUrl: "/success",
        userId: "user-1",
      }),
    ).rejects.toThrow(StripeApiError);
    await expect(
      createCheckoutSession(stripeMock as never, {
        cancelUrl: "/cancel",
        successUrl: "/success",
        userId: "user-1",
      }),
    ).rejects.toThrow("Failed to create checkout session");
  });

  it("wraps customer creation errors in StripeApiError", async () => {
    const { createCustomer, StripeApiError } = await import("#lib/server/billing/stripe.ts");
    const stripeMock = createMockStripe("customer", () => {
      throw new Error("Rate limited");
    });

    await expect(
      createCustomer(stripeMock as never, {
        email: "test@example.com",
        userId: "user-1",
      }),
    ).rejects.toThrow(StripeApiError);
  });

  it("wraps payment method listing errors in StripeApiError", async () => {
    const { listPaymentMethods, StripeApiError } = await import("#lib/server/billing/stripe.ts");
    const stripeMock = createMockStripe("paymentMethods", () => {
      throw new Error("Forbidden");
    });

    await expect(listPaymentMethods(stripeMock as never, "cus_123")).rejects.toThrow(StripeApiError);
  });

  it("wraps billing portal errors in StripeApiError", async () => {
    const { createBillingPortalSession, StripeApiError } = await import("#lib/server/billing/stripe.ts");
    const stripeMock = createMockStripe("portal", () => {
      throw new Error("Invalid customer");
    });

    await expect(
      createBillingPortalSession(stripeMock as never, {
        customerId: "cus_123",
        returnUrl: "/billing",
      }),
    ).rejects.toThrow(StripeApiError);
  });
});

describe("Idempotency key support", () => {
  it("passes idempotency key to checkout session", async () => {
    const mockCreate = mock().mockResolvedValue({ id: "cs_1", url: "https://stripe.com" });
    const mockStripe = { checkout: { sessions: { create: mockCreate } } };
    const { createCheckoutSession } = await import("#lib/server/billing/stripe.ts");

    await createCheckoutSession(mockStripe as never, {
      cancelUrl: "/cancel",
      idempotencyKey: "checkout-user-1-plan-pro",
      successUrl: "/success",
      userId: "user-1",
    });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ idempotencyKey: "checkout-user-1-plan-pro" }),
    );
  });

  it("omits options when no idempotency key", async () => {
    const mockCreate = mock().mockResolvedValue({ id: "cs_1", url: "https://stripe.com" });
    const mockStripe = { checkout: { sessions: { create: mockCreate } } };
    const { createCheckoutSession } = await import("#lib/server/billing/stripe.ts");

    await createCheckoutSession(mockStripe as never, {
      cancelUrl: "/cancel",
      successUrl: "/success",
      userId: "user-1",
    });

    expect(mockCreate).toHaveBeenCalledWith(expect.any(Object), undefined);
  });

  it("passes idempotency key to customer creation", async () => {
    const mockCreate = mock().mockResolvedValue({ id: "cus_1" });
    const mockStripe = { customers: { create: mockCreate } } as never;
    const { createCustomer } = await import("#lib/server/billing/stripe.ts");

    await createCustomer(mockStripe, {
      email: "test@example.com",
      idempotencyKey: "customer-user-1",
      userId: "user-1",
    });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ idempotencyKey: "customer-user-1" }),
    );
  });
});

describe("coupons → discounts migration", () => {
  it("uses discounts[] instead of coupons for checkout", async () => {
    const mockCreate = mock().mockResolvedValue({ id: "cs_1", url: "https://stripe.com" });
    const mockStripe = { checkout: { sessions: { create: mockCreate } } };
    const { createCheckoutSession } = await import("#lib/server/billing/stripe.ts");

    await createCheckoutSession(mockStripe as never, {
      cancelUrl: "/cancel",
      couponId: "coupon_50off",
      successUrl: "/success",
      userId: "user-1",
    });

    const callArgs = mockCreate.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(callArgs.discounts).toEqual([{ coupon: "coupon_50off" }]);
    expect(callArgs.coupons).toBeUndefined();
  });

  it("omits discounts when no couponId", async () => {
    const mockCreate = mock().mockResolvedValue({ id: "cs_1", url: "https://stripe.com" });
    const mockStripe = { checkout: { sessions: { create: mockCreate } } };
    const { createCheckoutSession } = await import("#lib/server/billing/stripe.ts");

    await createCheckoutSession(mockStripe as never, {
      cancelUrl: "/cancel",
      successUrl: "/success",
      userId: "user-1",
    });

    const callArgs = mockCreate.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(callArgs.discounts).toBeUndefined();
  });
});

describe("cancelStripeSubscription", () => {
  it("calls stripe.subscriptions.update with cancel_at_period_end: true", async () => {
    const { cancelStripeSubscription } = await import("#lib/server/billing/stripe.ts");
    const mockUpdate = mock().mockResolvedValue({ cancel_at_period_end: true });
    const mockStripe = { subscriptions: { update: mockUpdate } };

    const result = await cancelStripeSubscription(mockStripe as never, "sub_123");

    expect(mockUpdate).toHaveBeenCalledWith("sub_123", { cancel_at_period_end: true });
    expect(result.cancelAtPeriodEnd).toBe(true);
  });

  it("wraps errors in StripeApiError", async () => {
    const { cancelStripeSubscription, StripeApiError } = await import("#lib/server/billing/stripe.ts");
    const mockUpdate = mock().mockRejectedValue(new Error("Stripe down"));
    const mockStripe = { subscriptions: { update: mockUpdate } };

    await expect(cancelStripeSubscription(mockStripe as never, "sub_123")).rejects.toThrow(StripeApiError);
  });
});

describe("reactivateStripeSubscription", () => {
  it("calls stripe.subscriptions.update with cancel_at_period_end: false", async () => {
    const { reactivateStripeSubscription } = await import("#lib/server/billing/stripe.ts");
    const mockUpdate = mock().mockResolvedValue({ cancel_at_period_end: false });
    const mockStripe = { subscriptions: { update: mockUpdate } };

    const result = await reactivateStripeSubscription(mockStripe as never, "sub_123");

    expect(mockUpdate).toHaveBeenCalledWith("sub_123", { cancel_at_period_end: false });
    expect(result.cancelAtPeriodEnd).toBe(false);
  });

  it("wraps errors in StripeApiError", async () => {
    const { reactivateStripeSubscription, StripeApiError } = await import("#lib/server/billing/stripe.ts");
    const mockUpdate = mock().mockRejectedValue(new Error("Stripe down"));
    const mockStripe = { subscriptions: { update: mockUpdate } };

    await expect(reactivateStripeSubscription(mockStripe as never, "sub_123")).rejects.toThrow(StripeApiError);
  });
});
