import { createUser, deps, ORIGIN, send } from "#root/tests/http/gateway-harness.ts";
import { call, mailTo, signedIn, subscribe, subscriberOf } from "#root/tests/http/mail-client.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { announcement, auditLog, blogPost, notification, pushSubscription, user } from "#lib/server/db/tables/index.ts";
import { createNotification } from "#lib/domains/notifications/notify.server.ts";

const emailOf = (id: string) => deps.db.select().from(user).where(eq(user.id, id)).get()?.email ?? "";
const notificationsOf = (id: string) => deps.db.select().from(notification).where(eq(notification.userId, id)).all();

describe("mail recipients and links", () => {
  it("A-07 mails an appeal to the contact inbox and not to the typed address", async () => {
    deps.env.contactNotificationEmail = "inbox@vibekit.test";
    const body = { email: "stranger@example.org", message: "Please review", name: "A" };
    const response = await call("POST", "/api/appeal", { body });
    expect(response.status).toBe(200);
    expect(mailTo("inbox@vibekit.test")).toHaveLength(1);
    expect(mailTo("stranger@example.org")).toHaveLength(0);
  });

  it("b:B21 puts a real appeal link in the suspension mail", async () => {
    const admin = signedIn("admin");
    const target = createUser();
    const response = await call("POST", `/api/admin/users/${target}/ban`, {
      cookie: admin.cookie,
      body: { reason: "Spam" },
    });
    expect(response.status).toBe(200);
    const [mail] = mailTo(emailOf(target));
    expect(mail?.html).toContain(`${ORIGIN}/appeal`);
    expect(mail?.html).not.toContain("{{");
  });

  it("b:B22 links a comment mail to the post slug on the configured origin", async () => {
    const author = createUser();
    const id = Bun.randomUUIDv7();
    deps.db
      .insert(blogPost)
      .values({ id, authorId: author, slug: "linked-post", title: "Linked", status: "published" })
      .run();
    const writer = signedIn("admin");
    const response = await call("POST", `/api/comments/${id}`, { cookie: writer.cookie, body: { content: "Hi" } });
    expect(response.status).toBe(201);
    await Bun.sleep(20);
    const [mail] = mailTo(emailOf(author));
    expect(mail?.text).toContain(`${ORIGIN}/blog/linked-post`);
  });
});

describe("newsletter tokens", () => {
  it("A-16 changes nothing on GET confirm and confirms on POST", async () => {
    const { row } = await subscribe("get-safe@example.org");
    const path = `/api/newsletter/confirm?token=${row.confirmationToken}`;
    const page = await send(path);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('method="post"');
    expect(subscriberOf(row.email)?.status).toBe("pending");
    const confirmed = await call("POST", path);
    expect(confirmed.status).toBe(303);
    expect(confirmed.headers.get("location")).toBe("/blog?newsletter=confirmed");
    expect(subscriberOf(row.email)?.status).toBe("confirmed");
  });

  it("A-16 changes nothing on GET unsubscribe", async () => {
    const { row } = await subscribe("scanner@example.org");
    const page = await send(`/api/newsletter/unsubscribe?token=${row.unsubscribeToken}`);
    expect(page.status).toBe(200);
    expect(subscriberOf(row.email)?.status).toBe("pending");
  });

  it("A-16 keeps the confirm and unsubscribe tokens apart", async () => {
    const { row } = await subscribe("two-tokens@example.org");
    expect(row.unsubscribeToken).not.toBe(row.confirmationToken);
    const wrong = await call("POST", `/api/newsletter/unsubscribe?token=${row.confirmationToken}`);
    expect(wrong.status).toBe(404);
  });

  it("A-16 does not subscribe again from an old confirm link", async () => {
    const { row } = await subscribe("old-link@example.org");
    const link = `/api/newsletter/confirm?token=${row.confirmationToken}`;
    await call("POST", link);
    await call("POST", `/api/newsletter/unsubscribe?token=${row.unsubscribeToken}`);
    expect((await call("POST", link)).status).toBe(404);
    expect(subscriberOf(row.email)?.status).toBe("unsubscribed");
  });

  it("A-16 resends to a pending address after the cooldown", async () => {
    const email = "resend@example.org";
    await subscribe(email);
    await subscribe(email);
    expect(mailTo(email)).toHaveLength(1);
    const { newsletterSubscriber } = await import("#lib/server/db/tables/index.ts");
    deps.db
      .update(newsletterSubscriber)
      .set({ updatedAt: new Date(Date.now() - 25 * 60 * 60 * 1000) })
      .where(eq(newsletterSubscriber.email, email))
      .run();
    const { response } = await subscribe(email);
    expect(response.status).toBe(200);
    expect(mailTo(email)).toHaveLength(2);
  });

  it("A-17 sends a one-click header on the configured origin that unsubscribes by form POST", async () => {
    const { row } = await subscribe("one-click@example.org");
    const header = mailTo(row.email)[0]?.headers?.["List-Unsubscribe"] ?? "";
    expect(header).toBe(`<${ORIGIN}/api/newsletter/unsubscribe?token=${row.unsubscribeToken}>`);
    const body = "List-Unsubscribe=One-Click";
    const response = await send(header.slice(1 + ORIGIN.length, -1), {
      method: "POST",
      body,
      headers: { "content-type": "application/x-www-form-urlencoded", "content-length": String(body.length) },
    });
    expect(response.status).toBe(200);
    expect(subscriberOf(row.email)?.status).toBe("unsubscribed");
  });
});

describe("announcements and notifications", () => {
  it("c:B07 answers 400 to an empty announcement update", async () => {
    const admin = signedIn("admin");
    const id = Bun.randomUUIDv7();
    deps.db.insert(announcement).values({ id, message: "Hello" }).run();
    const response = await call("PATCH", `/api/admin/announcements/${id}`, { cookie: admin.cookie, body: {} });
    expect(response.status).toBe(400);
  });

  it("c:B17 refuses a broadcast link that leaves the site", async () => {
    const admin = signedIn("admin");
    for (const link of ["javascript:alert(1)", "https://evil.example", "//evil.example", "/\\evil.example"]) {
      const response = await call("POST", "/api/admin/notifications/broadcast", {
        cookie: admin.cookie,
        body: { link, target: "admins", title: "Bad link" },
      });
      expect([link, response.status]).toEqual([link, 400]);
    }
    expect(notificationsOf(admin.id)).toHaveLength(0);
  });

  it("c:B17 drops an off-site link when a notification is inserted", async () => {
    const owner = createUser();
    await createNotification(deps.db, { userId: owner, title: "Link", link: "/\\evil.example" });
    expect(notificationsOf(owner)[0]?.link).toBeNull();
  });

  it("b:B17 moves a push subscription to the user who subscribes last", async () => {
    const [first, second] = [signedIn(), signedIn()];
    const body = { auth: "auth", endpoint: "https://push.example/shared", p256dh: "key" };
    await call("POST", "/api/push/subscribe", { cookie: first.cookie, body });
    await call("POST", "/api/push/subscribe", { cookie: second.cookie, body });
    const rows = deps.db.select().from(pushSubscription).where(eq(pushSubscription.endpoint, body.endpoint)).all();
    expect(rows.map((entry) => entry.userId)).toEqual([second.id]);
  });

  it("A-40 records one audit entry, by the admin, for a broadcast", async () => {
    const admin = signedIn("admin");
    const response = await call("POST", "/api/admin/notifications/broadcast", {
      cookie: admin.cookie,
      body: { target: "admins", title: "Audited" },
    });
    expect(response.status).toBe(201);
    const entries = deps.db.select().from(auditLog).where(eq(auditLog.action, "notification.broadcast")).all();
    expect(entries.map((entry) => entry.userId)).toEqual([admin.id]);
  });
});
