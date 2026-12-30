import { eq } from "drizzle-orm";

import { newsletterSubscriber } from "#lib/server/db/tables/index.ts";
import { deps } from "#root/tests/http/gateway-harness.ts";
import { call, subscribe, subscriberOf } from "#root/tests/http/mail-client.ts";
import { subscribeSchema } from "#lib/domains/newsletter/contract.ts";
import { describe, expect, it } from "bun:test";

describe("subscribeSchema", () => {
  it("validates email only", () => {
    const result = subscribeSchema.safeParse({ email: "test@example.com" });
    expect(result.success).toBeTruthy();
  });

  it("validates email with name and source", () => {
    const result = subscribeSchema.safeParse({
      email: "test@example.com",
      name: "John Doe",
      source: "blog",
    });
    expect(result.success).toBeTruthy();
  });

  it("rejects missing email", () => {
    const result = subscribeSchema.safeParse({});
    expect(result.success).toBeFalsy();
  });

  it("rejects invalid email", () => {
    const result = subscribeSchema.safeParse({ email: "not-an-email" });
    expect(result.success).toBeFalsy();
  });

  it("rejects empty email", () => {
    const result = subscribeSchema.safeParse({ email: "" });
    expect(result.success).toBeFalsy();
  });

  it("defaults source to blog", () => {
    const data = subscribeSchema.parse({ email: "test@example.com" });
    expect(data.source).toBe("blog");
  });

  it("accepts all valid sources", () => {
    for (const source of ["blog", "footer", "post"] as const) {
      const result = subscribeSchema.safeParse({ email: "test@example.com", source });
      expect(result.success).toBeTruthy();
    }
  });

  it("rejects invalid source", () => {
    const result = subscribeSchema.safeParse({ email: "test@example.com", source: "popup" });
    expect(result.success).toBeFalsy();
  });

  it("name is optional", () => {
    const data = subscribeSchema.parse({ email: "test@example.com" });
    expect(data.name).toBeUndefined();
  });

  it("rejects name exceeding 200 chars", () => {
    const result = subscribeSchema.safeParse({ email: "test@example.com", name: "a".repeat(201) });
    expect(result.success).toBeFalsy();
  });

  it("trims name whitespace", () => {
    const data = subscribeSchema.parse({ email: "test@example.com", name: "  John  " });
    expect(data.name).toBe("John");
  });
});

describe("confirmation token logic", () => {
  const HOUR_MS = 60 * 60 * 1000;

  async function pending(email: string, ageInHours: number) {
    const { row } = await subscribe(email);
    deps.db
      .update(newsletterSubscriber)
      .set({ updatedAt: new Date(Date.now() - ageInHours * HOUR_MS) })
      .where(eq(newsletterSubscriber.email, email))
      .run();
    return row;
  }

  const confirm = (token: string) => call("POST", `/api/newsletter/confirm?token=${token}`);

  it("token is valid within 24 hours", async () => {
    const row = await pending("fresh@example.org", 23);

    expect((await confirm(row.confirmationToken)).status).toBe(303);
    expect(subscriberOf("fresh@example.org")?.status).toBe("confirmed");
  });

  it("token expires after 24 hours", async () => {
    const row = await pending("stale@example.org", 25);

    expect((await confirm(row.confirmationToken)).status).toBe(410);
  });

  it("moves from pending to confirmed, unsubscribed and back to pending", async () => {
    const email = "cycle@example.org";
    const status = () => subscriberOf(email)?.status;
    const row = await pending(email, 0);
    await confirm(row.confirmationToken);
    expect(status()).toBe("confirmed");
    await call("POST", `/api/newsletter/unsubscribe?token=${row.unsubscribeToken}`);
    expect(status()).toBe("unsubscribed");
    await subscribe(email);
    expect(status()).toBe("pending");
  });
});
