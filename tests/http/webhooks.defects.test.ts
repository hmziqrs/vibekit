import { createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { relayAuditEvents } from "#lib/domains/webhooks/service.server.ts";
import * as tables from "#lib/server/db/tables/index.ts";

const person = () => {
  const id = createUser({ role: "admin", twoFactorEnabled: true });
  return { id, cookie: sessionCookie(id) };
};

function call(who: { cookie: string }, method: string, path: string, body?: unknown) {
  const text = body === undefined ? "" : JSON.stringify(body);
  return send(path, {
    method,
    headers: {
      cookie: who.cookie,
      origin: ORIGIN,
      "content-type": "application/json",
      "content-length": String(Buffer.byteLength(text)),
    },
    ...(body === undefined ? {} : { body: text }),
  });
}

const addEndpoint = (userId: string, url: string, events: string[]) => {
  const id = Bun.randomUUIDv7();
  deps.db.insert(tables.webhookEndpoint).values({ id, userId, url, events, secret: "whsec_test" }).run();
  return id;
};

const jobsFor = (endpointId: string) =>
  deps.db
    .select()
    .from(tables.job)
    .where(eq(tables.job.name, "webhook.deliver"))
    .all()
    .filter((row) => row.payload["endpointId"] === endpointId);

describe("outgoing webhooks", () => {
  it("c:B33 does not post to a stored URL that points at a private address", async () => {
    let hits = 0;
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch: () => {
        hits += 1;
        return new Response("secret");
      },
    });
    const who = person();
    const id = addEndpoint(who.id, `http://127.0.0.1:${server.port}/hook`, ["*"]);
    const response = await call(who, "POST", `/api/webhooks/${id}/test`);
    await server.stop(true);
    expect(response.status).toBe(200);
    expect(hits).toBe(0);
    const [delivery] = deps.db
      .select()
      .from(tables.webhookDelivery)
      .where(eq(tables.webhookDelivery.endpointId, id))
      .all();
    expect(delivery?.responseBody).toBeNull();
  });

  it("b:B24 delivers an event that another part of the API records", async () => {
    const who = person();
    const id = addEndpoint(who.id, "https://hooks.example.com/in", ["item.create"]);
    expect((await call(who, "POST", "/api/items", { name: "Lamp" })).status).toBe(201);
    relayAuditEvents(deps.db);
    relayAuditEvents(deps.db);
    expect(jobsFor(id).map((row) => row.payload["eventType"])).toEqual(["item.create"]);
  });

  it("b:B24 accepts a subscription to the events the webhook routes send", async () => {
    const response = await call(person(), "POST", "/api/webhooks", {
      url: "https://hooks.example.com/in",
      events: ["webhook.delete", "blog_tag.update"],
    });
    expect(response.status).toBe(201);
  });

  it("b:B25 answers 404 and records nothing when the webhook does not exist", async () => {
    const who = person();
    const missing = Bun.randomUUIDv7();
    expect((await call(who, "DELETE", `/api/webhooks/${missing}`)).status).toBe(404);
    expect(deps.db.select().from(tables.auditLog).where(eq(tables.auditLog.entityId, missing)).all()).toEqual([]);
  });
});
