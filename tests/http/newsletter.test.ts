import { send } from "#root/tests/http/gateway-harness.ts";
import { call, signedIn, subscribe, subscriberOf } from "#root/tests/http/mail-client.ts";
import { describe, expect, it } from "bun:test";

describe("newsletter", () => {
  it("answers each subscription state", async () => {
    const email = "states@example.org";
    const first = await subscribe(email);
    expect(first.response.status).toBe(201);
    await call("POST", `/api/newsletter/confirm?token=${first.row.confirmationToken}`);
    const again = await subscribe(email);
    expect(await again.response.json()).toEqual({ message: "Already subscribed", success: true });
    const link = await send(`/api/newsletter/confirm?token=${first.row.confirmationToken}`);
    expect(link.headers.get("location")).toBe("/blog?newsletter=already-confirmed");
    await call("POST", `/api/newsletter/unsubscribe?token=${first.row.unsubscribeToken}`);
    const repeat = await call("POST", `/api/newsletter/unsubscribe?token=${first.row.unsubscribeToken}`);
    expect(await repeat.json()).toEqual({ message: "Already unsubscribed", success: true });
    await subscribe(email);
    expect(subscriberOf(email)?.status).toBe("pending");
  });

  it("rejects missing and unknown tokens and bad addresses", async () => {
    expect((await send("/api/newsletter/confirm")).status).toBe(400);
    expect((await send("/api/newsletter/confirm?token=nope")).status).toBe(404);
    expect((await call("POST", "/api/newsletter/unsubscribe?token=nope")).status).toBe(404);
    expect((await call("POST", "/api/newsletter/subscribe", { body: { email: "nope" } })).status).toBe(400);
  });

  it("lists, counts and deletes subscribers for admins without their tokens", async () => {
    const admin = signedIn("admin");
    const { row } = await subscribe("listed@example.org");
    const listed = await call("GET", "/api/admin/newsletter/subscribers?status=pending&limit=100", admin);
    const page = (await listed.json()) as { page: number; total: number; subscribers: Record<string, unknown>[] };
    const mine = page.subscribers.find((entry) => entry["id"] === row.id);
    expect(Object.keys(mine ?? {}).toSorted()).toEqual([
      "confirmedAt",
      "createdAt",
      "email",
      "id",
      "name",
      "source",
      "status",
    ]);
    const stats = await call("GET", "/api/admin/newsletter/stats", admin);
    expect(Object.keys((await stats.json()) as object).toSorted()).toEqual([
      "bounced",
      "confirmed",
      "pending",
      "unsubscribed",
    ]);
    const path = `/api/admin/newsletter/subscribers/${row.id}`;
    expect((await call("DELETE", path, admin)).status).toBe(200);
    expect((await call("DELETE", path, admin)).status).toBe(404);
    expect((await call("GET", "/api/admin/newsletter/stats", signedIn())).status).toBe(403);
  });
});
