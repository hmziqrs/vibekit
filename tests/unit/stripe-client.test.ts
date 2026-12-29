import { beforeEach, describe, expect, it, mock } from "bun:test";

const mockConstructEvent = mock();
const mockCreateSession = mock();
const mockCreatePortalSession = mock();
const mockCreateCustomer = mock();
const mockListPaymentMethods = mock();

await mock.module("stripe", () => ({
  default: mock().mockReturnValue({
    billingPortal: { sessions: { create: mockCreatePortalSession } },
    checkout: { sessions: { create: mockCreateSession } },
    customers: { create: mockCreateCustomer },
    paymentMethods: { list: mockListPaymentMethods },
    webhooks: { constructEventAsync: mockConstructEvent },
  }),
}));

function createMockStripe() {
  return {
    billingPortal: { sessions: { create: mockCreatePortalSession } },
    checkout: { sessions: { create: mockCreateSession } },
    customers: { create: mockCreateCustomer },
    paymentMethods: { list: mockListPaymentMethods },
    webhooks: { constructEventAsync: mockConstructEvent },
  } as never;
}

beforeEach(() => {
  mockCreateSession.mockClear();
  mockCreatePortalSession.mockClear();
  mockCreateCustomer.mockClear();
  mockListPaymentMethods.mockClear();
  mockConstructEvent.mockClear();
});

describe("getStripeClient", () => {
  it("returns null when no secret key provided", async () => {
    const { getStripeClient } = await import("#lib/domains/billing/stripe.server.ts");
    expect(getStripeClient()).toBeNull();
  });

  it("returns null when secret key is empty string", async () => {
    const { getStripeClient } = await import("#lib/domains/billing/stripe.server.ts");
    expect(getStripeClient("")).toBeNull();
  });

  it("creates a client when secret key is provided", async () => {
    const { getStripeClient } = await import("#lib/domains/billing/stripe.server.ts");
    const client = getStripeClient("sk_test_123");
    expect(client).toBeDefined();
    expect(client).not.toBeNull();
  });

  it("returns same instance on subsequent calls", async () => {
    const { getStripeClient } = await import("#lib/domains/billing/stripe.server.ts");
    const a = getStripeClient("sk_test_456");
    const b = getStripeClient("sk_test_456");
    expect(a).toBe(b);
  });
});

describe("createCheckoutSession", () => {
  it("creates session with correct parameters", async () => {
    const { createCheckoutSession } = await import("#lib/domains/billing/stripe.server.ts");
    mockCreateSession.mockResolvedValue({
      id: "cs_test_123",
      url: "https://checkout.stripe.com/test",
    });

    const result = await createCheckoutSession(createMockStripe(), {
      cancelUrl: "https://app.com/cancel",
      mode: "subscription",
      priceId: "price_123",
      successUrl: "https://app.com/success",
      userId: "user-1",
    });

    expect(result.sessionId).toBe("cs_test_123");
    expect(result.url).toBe("https://checkout.stripe.com/test");
    const callArgs = mockCreateSession.mock.calls[0]?.[0];
    expect(callArgs.mode).toBe("subscription");
    expect(callArgs.line_items).toEqual([{ price: "price_123", quantity: 1 }]);
    expect(callArgs.client_reference_id).toBe("user-1");
  });

  it("includes subscription_data when trialDays > 0", async () => {
    const { createCheckoutSession } = await import("#lib/domains/billing/stripe.server.ts");
    mockCreateSession.mockResolvedValue({ id: "cs_test", url: "https://stripe.com" });

    await createCheckoutSession(createMockStripe(), {
      cancelUrl: "https://cancel",
      priceId: "price_abc",
      successUrl: "https://success",
      trialDays: 14,
      userId: "user-2",
    });

    expect(mockCreateSession.mock.calls[0]?.[0].subscription_data).toEqual({
      metadata: { userId: "user-2" },
      trial_period_days: 14,
    });
  });

  it("omits the trial period when trialDays is 0", async () => {
    const { createCheckoutSession } = await import("#lib/domains/billing/stripe.server.ts");
    mockCreateSession.mockResolvedValue({ id: "cs_test", url: "https://stripe.com" });

    await createCheckoutSession(createMockStripe(), {
      cancelUrl: "https://cancel",
      priceId: "price_abc",
      successUrl: "https://success",
      trialDays: 0,
      userId: "user-3",
    });

    expect(mockCreateSession.mock.calls[0]?.[0].subscription_data).toEqual({ metadata: { userId: "user-3" } });
  });

  it("defaults mode to subscription", async () => {
    const { createCheckoutSession } = await import("#lib/domains/billing/stripe.server.ts");
    mockCreateSession.mockResolvedValue({ id: "cs_test", url: "https://stripe.com" });

    await createCheckoutSession(createMockStripe(), {
      cancelUrl: "https://cancel",
      successUrl: "https://success",
      userId: "user-4",
    });

    expect(mockCreateSession.mock.calls[0]?.[0].mode).toBe("subscription");
  });

  it("passes customer email when provided", async () => {
    const { createCheckoutSession } = await import("#lib/domains/billing/stripe.server.ts");
    mockCreateSession.mockResolvedValue({ id: "cs_test", url: "https://stripe.com" });

    await createCheckoutSession(createMockStripe(), {
      cancelUrl: "https://cancel",
      customerEmail: "test@example.com",
      successUrl: "https://success",
      userId: "user-5",
    });

    expect(mockCreateSession.mock.calls[0]?.[0].customer_email).toBe("test@example.com");
  });
});

describe("createBillingPortalSession", () => {
  it("creates portal session with correct parameters", async () => {
    const { createBillingPortalSession } = await import("#lib/domains/billing/stripe.server.ts");
    mockCreatePortalSession.mockResolvedValue({ url: "https://billing.stripe.com/portal" });

    const result = await createBillingPortalSession(createMockStripe(), {
      customerId: "cus_123",
      returnUrl: "https://app.com/settings",
    });

    expect(result.url).toBe("https://billing.stripe.com/portal");
    expect(mockCreatePortalSession).toHaveBeenCalledWith({
      customer: "cus_123",
      return_url: "https://app.com/settings",
    });
  });
});

describe("verifyWebhookSignature", () => {
  it("calls constructEvent with correct arguments", async () => {
    const { verifyWebhookSignature } = await import("#lib/domains/billing/stripe.server.ts");
    const mockEvent = { type: "checkout.session.completed" };
    mockConstructEvent.mockReturnValue(mockEvent);

    const event = await verifyWebhookSignature(createMockStripe(), {
      body: '{"type":"test"}',
      signature: "sig_header_value",
      webhookSecret: "whsec_123",
    });

    expect(mockConstructEvent).toHaveBeenCalledWith('{"type":"test"}', "sig_header_value", "whsec_123");
    expect<unknown>(event).toEqual(mockEvent);
  });

  it("throws when signature is invalid", async () => {
    const { verifyWebhookSignature } = await import("#lib/domains/billing/stripe.server.ts");
    mockConstructEvent.mockImplementation(() => {
      throw new Error("Invalid signature");
    });

    await expect(
      verifyWebhookSignature(createMockStripe(), {
        body: "body",
        signature: "bad_sig",
        webhookSecret: "whsec_123",
      }),
    ).rejects.toThrow("Webhook signature verification failed");
  });

  it("throws when webhook secret is wrong", async () => {
    const { verifyWebhookSignature } = await import("#lib/domains/billing/stripe.server.ts");
    mockConstructEvent.mockImplementation(() => {
      throw new Error("No signatures found matching the expected signature");
    });

    await expect(
      verifyWebhookSignature(createMockStripe(), {
        body: "body",
        signature: "sig",
        webhookSecret: "wrong_secret",
      }),
    ).rejects.toThrow("Webhook signature verification failed");
  });

  it("returns event data for valid signature", async () => {
    const { verifyWebhookSignature } = await import("#lib/domains/billing/stripe.server.ts");
    const event = {
      data: { object: { id: "evt_123" } },
      type: "invoice.payment_succeeded",
    };
    mockConstructEvent.mockReturnValue(event);

    const result = await verifyWebhookSignature(createMockStripe(), {
      body: "raw_body",
      signature: "valid_sig",
      webhookSecret: "whsecret",
    });

    expect(result.type).toBe("invoice.payment_succeeded");
    expect((result.data.object as { id: string }).id).toBe("evt_123");
  });
});
