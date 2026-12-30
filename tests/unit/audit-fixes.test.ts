import { deps } from "#root/tests/http/gateway-harness.ts";
import { signedIn, userByEmail } from "#root/tests/http/auth-client.ts";
import { call, createOrg, join, person } from "#root/tests/http/orgs-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { createComment } from "#lib/domains/comments/service.server.ts";
import * as tables from "#lib/server/db/tables/index.ts";
import { createWebhookEndpoint, listWebhookEndpoints } from "#lib/domains/webhooks/delivery.server.ts";
import { load } from "#src/routes/(admin)/admin/audit/+page.server.ts";

async function webhook() {
  const owner = person().id;
  const created = await createWebhookEndpoint(deps.db, owner, {
    events: ["item.created"],
    url: "https://example.com/h",
  });
  return { owner, created };
}

async function htmlFor(content: string) {
  const author = person().id;
  const postId = Bun.randomUUIDv7();
  deps.db
    .insert(tables.blogPost)
    .values({ id: postId, authorId: author, title: "Post", slug: postId, status: "published", publishedAt: new Date() })
    .run();
  const mailing = { email: deps.email, origin: "http://localhost:3000" };
  const actor = { userId: author, role: "user", ipAddress: "203.0.113.5", userAgent: "test" };
  const { id } = await createComment(deps.db, mailing, actor as never, postId, { content });
  return deps.db.select().from(tables.comment).where(eq(tables.comment.id, id)).get()?.htmlContent ?? "";
}

async function leaveAs(role: "member" | "admin" | "viewer") {
  const owner = person();
  const org = await createOrg(owner);
  const guest = await join(owner, org.id, role);
  const response = await call(guest, "POST", `/api/orgs/${org.id}/leave`);
  const remaining = deps.db
    .select()
    .from(tables.organizationMember)
    .where(eq(tables.organizationMember.userId, guest.id))
    .all();
  return { status: response.status, remaining: remaining.length };
}

describe("audit log count", () => {
  it("counts every entry while loading only one page", async () => {
    deps.db
      .insert(tables.auditLog)
      .values(
        Array.from({ length: 60 }, (_, index) => ({
          action: "count.probe",
          entityId: String(index),
          entityType: "probe",
          userId: null,
        })),
      )
      .run();
    const url = new URL("http://localhost/admin/audit?action=count.probe");
    const data = await load({ locals: { deps }, url } as never);
    expect(data).toMatchObject({ total: 60, pageSize: 50 });
    expect((data as { logs: unknown[] }).logs).toHaveLength(50);
  });
});

describe("webhook secret protection", () => {
  it("leaves the secret out of the endpoint list", async () => {
    const { owner, created } = await webhook();
    const listed = await listWebhookEndpoints(deps.db, owner);
    expect(listed).toHaveLength(1);
    expect(JSON.stringify(listed)).not.toContain(created.secret);
  });

  it("returns the secret when an endpoint is created", async () => {
    const { created } = await webhook();
    expect(created.secret.length).toBeGreaterThan(20);
  });
});

describe("comment htmlContent safety", () => {
  it("never stores raw script from the author as HTML", async () => {
    const html = await htmlFor('hello <script>alert("xss")</script>');
    expect(html).toContain("hello");
    expect(html).not.toContain("<script");
  });
});

describe("profile bio", () => {
  it("saves the bio sent with a profile update", async () => {
    const { browser, email } = await signedIn();
    const response = await browser.post("/api/auth/update-user", { bio: "Hello world", name: "Test" });
    expect(response.status).toBe(200);
    expect(userByEmail(email).bio).toBe("Hello world");
  });

  it("clears the bio when an empty one is sent as null", async () => {
    const { browser, email } = await signedIn({ bio: "old" });
    await browser.post("/api/auth/update-user", { bio: null });
    expect(userByEmail(email).bio).toBeNull();
  });
});

describe("organization leave endpoint", () => {
  it("blocks the owner from leaving", async () => {
    const owner = person();
    const org = await createOrg(owner);
    expect((await call(owner, "POST", `/api/orgs/${org.id}/leave`)).status).toBe(403);
  });

  it.each(["member", "admin", "viewer"] as const)("lets a %s leave", async (role) => {
    expect(await leaveAs(role)).toEqual({ status: 200, remaining: 0 });
  });
});

describe("rate limiting on org endpoints", () => {
  it("limits how fast one user can create organizations", async () => {
    const who = person();
    const statuses: number[] = [];
    for (let count = 0; count < 30 && !statuses.includes(429); count++) {
      statuses.push((await call(who, "POST", "/api/orgs", { name: Bun.randomUUIDv7() })).status);
    }
    expect(statuses.at(-1)).toBe(429);
  });
});
