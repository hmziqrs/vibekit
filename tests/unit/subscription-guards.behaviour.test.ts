import { createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

import { createOrganization } from "#lib/domains/orgs/service.server.ts";
import { subscription, subscriptionPlan } from "#lib/server/db/tables/index.ts";

function freePlan(): string {
  const id = Bun.randomUUIDv7();
  deps.db.insert(subscriptionPlan).values({ id, name: id, slug: id, priceInCents: 0, interval: "month" }).run();
  return id;
}

async function checkout(userId: string, path: string): Promise<number> {
  const text = JSON.stringify({ planId: freePlan(), successUrl: "/done", cancelUrl: "/back" });
  const response = await send(path, {
    method: "POST",
    body: text,
    headers: {
      cookie: sessionCookie(userId),
      origin: ORIGIN,
      "content-type": "application/json",
      "content-length": String(Buffer.byteLength(text)),
    },
  });
  return response.status;
}

const subscriptions = () => deps.db.select().from(subscription).all();

describe("free plan checkout duplicate subscription guard", () => {
  it("lets a user without a subscription check out once", async () => {
    const user = createUser();

    expect(await checkout(user, "/api/billing/checkout")).toBeLessThan(300);
    expect(await checkout(user, "/api/billing/checkout")).toBe(409);
    expect(subscriptions().filter((row) => row.userId === user)).toHaveLength(1);
  });

  it("refuses a second subscription for an organization", async () => {
    const owner = createUser();
    const org = await createOrganization(deps.db, owner, { name: Bun.randomUUIDv7() });
    const path = `/api/orgs/${org.id}/billing/checkout`;

    expect(await checkout(owner, path)).toBeLessThan(300);
    expect(await checkout(owner, path)).toBe(409);
    expect(subscriptions().filter((row) => row.organizationId === org.id)).toHaveLength(1);
  });
});
