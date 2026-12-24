import { describe, expect, it } from "bun:test";

import { newsletterSubscriber } from "#lib/server/db/tables/index.ts";
import { handleBounce } from "#lib/server/email/bounce-handler.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

function setup() {
  const db = createTestDb();
  db.insert(newsletterSubscriber)
    .values({
      id: "sub-1",
      email: "bounced@example.com",
      status: "confirmed",
      unsubscribeToken: "token-1",
      confirmationToken: "confirm-1",
      updatedAt: new Date(0),
    })
    .run();
  const subscriber = () => db.select().from(newsletterSubscriber).get();
  return { db, subscriber };
}

describe("handleBounce", () => {
  it("marks subscriber as bounced", async () => {
    const { db, subscriber } = setup();
    await handleBounce(db, "bounced@example.com");
    expect(subscriber()?.status).toBe("bounced");
    expect(subscriber()?.updatedAt?.getTime()).toBeGreaterThan(0);
  });

  it("does nothing when subscriber not found", async () => {
    const { db, subscriber } = setup();
    await handleBounce(db, "unknown@example.com");
    expect(subscriber()?.status).toBe("confirmed");
    expect(subscriber()?.updatedAt?.getTime()).toBe(0);
  });
});
