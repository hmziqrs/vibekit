import { afterAll, beforeEach, describe, expect, it, mock, spyOn } from "bun:test";

import { job } from "#lib/server/db/tables/index.ts";
import { createEmailService, EmailService } from "#lib/server/email/index.ts";
import { createQueuedEmailClient } from "#lib/server/email/queued-client.server.ts";
import * as transport from "#lib/server/email/transport.server.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const ORIGIN = "https://vibekit.link";
const delivered = mock();
spyOn(transport, "createMailTransport").mockReturnValue({ send: delivered });

const temporary = temporaryDatabase();
afterAll(temporary.remove);
const { db } = temporary;
const service = createEmailService(createQueuedEmailClient(db), ORIGIN);

beforeEach(() => {
  db.delete(job).run();
});

interface Queued {
  to: string;
  subject: string;
  fromName?: string;
  locale: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
}

function queued(): Queued {
  const rows = db.select().from(job).all();
  expect(rows.map((row) => [row.name, row.status])).toEqual([["email.send", "queued"]]);
  expect(delivered).not.toHaveBeenCalled();
  return rows[0]?.payload as unknown as Queued;
}

type Send = [method: string, send: (to: string) => Promise<unknown>, subject: string, contains: string];

const person = { planName: "Pro", userName: "Alice" };
const SENDS: Send[] = [
  [
    "sendPasswordReset",
    (to) => service.sendPasswordReset(to, `${ORIGIN}/reset?token=abc`, "John"),
    "Reset your Vibekit password",
    "/reset?token=abc",
  ],
  [
    "sendEmailVerification",
    (to) => service.sendEmailVerification(to, `${ORIGIN}/verify?token=abc`, "Jane"),
    "Verify your email address",
    "/verify?token=abc",
  ],
  [
    "sendContactNotification",
    (to) =>
      service.sendContactNotification(
        { email: "sender@example.test", message: "I have a question.", name: "Sender Name", subject: "Pricing" },
        to,
      ),
    "Contact: Pricing",
    "Sender Name",
  ],
  [
    "sendNewsletterConfirmation",
    (to) => service.sendNewsletterConfirmation(to, `${ORIGIN}/confirm?token=abc`),
    "Confirm your subscription to Vibekit Blog",
    "/confirm?token=abc",
  ],
  ["sendWelcome", (to) => service.sendWelcome(to, "Alice"), "Welcome to Vibekit!", "Alice"],
  ["sendPaymentFailed", (to) => service.sendPaymentFailed(to, person), "Payment failed: action required", "Alice"],
  [
    "sendPaymentSucceeded",
    (to) => service.sendPaymentSucceeded(to, { ...person, amount: "$9.99", periodEnd: "2025-07-01" }),
    "Payment receipt: $9.99",
    "$9.99",
  ],
  [
    "sendSubscriptionCanceled",
    (to) => service.sendSubscriptionCanceled(to, { ...person, endDate: "2025-07-01" }),
    "Subscription canceled",
    "2025-07-01",
  ],
  [
    "sendTrialEndingSoon",
    (to) => service.sendTrialEndingSoon(to, { ...person, trialEndDate: "2025-06-15" }),
    "Your Pro trial ends soon",
    "2025-06-15",
  ],
  [
    "sendPlanChanged",
    (to) =>
      service.sendPlanChanged(to, {
        effectiveDate: "2025-06-01",
        newPlanName: "Pro",
        oldPlanName: "Free",
        userName: "Alice",
      }),
    "Subscription updated: Pro",
    "Free",
  ],
  [
    "sendSecurityAlert",
    (to) => service.sendSecurityAlert(to, { eventTime: "2025-06-01T12:00:00Z", eventType: "new_device" }),
    "Security alert: new device",
    ORIGIN,
  ],
  [
    "sendAccountSuspended",
    (to) => service.sendAccountSuspended(to, { reason: "Terms violation" }),
    "Your account has been suspended",
    "Terms violation",
  ],
  [
    "sendAccountSuspended",
    (to) => service.sendAccountSuspended(to, { expiresAt: "2025-07-01", reason: "Terms violation" }),
    "Your account has been temporarily suspended",
    "Terms violation",
  ],
  [
    "sendTeamInvite",
    (to) =>
      service.sendTeamInvite(to, {
        expiresAt: "2025-07-01",
        inviteUrl: `${ORIGIN}/invite/abc`,
        inviterName: "Bob",
        organizationName: "Acme Inc",
        role: "member",
      }),
    "Bob invited you to join Acme Inc",
    "/invite/abc",
  ],
  [
    "sendAccountDeleted",
    (to) => service.sendAccountDeleted(to, { reactivationUrl: `${ORIGIN}/reactivate?token=x` }),
    "Your account has been deleted",
    "/reactivate?token=x",
  ],
  [
    "sendCommentNotification",
    (to) =>
      service.sendCommentNotification(to, {
        commentAuthorName: "Bob",
        commentExcerpt: "Great post!",
        postTitle: "Hello World",
        postUrl: `${ORIGIN}/blog/hello-world`,
      }),
    'New comment on "Hello World"',
    "/blog/hello-world",
  ],
];

describe("every mail is queued", () => {
  it("covers each send method of the service", () => {
    const methods = Object.getOwnPropertyNames(EmailService.prototype).filter((name) => name.startsWith("send"));
    expect(new Set(SENDS.map(([method]) => method))).toEqual(new Set(methods));
  });

  it.each(SENDS)("%s links to the site by its full address: %s", async (_method, send) => {
    await send("reader@example.test");
    const { html, text } = queued();
    expect(html).not.toContain('href="/');
    expect(text).not.toMatch(/\s\/app\//);
  });

  it.each(SENDS)("%s inserts one email.send job: %s", async (_method, send, subject, contains) => {
    await send("user@example.test");
    const mail = queued();
    expect(mail).toMatchObject({ to: "user@example.test", subject, locale: "en" });
    expect(mail.html).toContain(contains);
    expect(mail.text).toContain(contains);
  });

  it("returns a queued result instead of a delivery", async () => {
    expect(await service.sendPasswordReset("user@example.test", ORIGIN)).toEqual({
      ok: true,
      delivered: [],
      queued: ["user@example.test"],
    });
  });

  it("puts the unsubscribe token in the List-Unsubscribe header", async () => {
    await service.sendNewsletterConfirmation("user@example.test", ORIGIN, { unsubscribeToken: "tok123" });
    const mail = queued();
    expect(mail.fromName).toBe("Vibekit Blog");
    expect(mail.headers?.["List-Unsubscribe"]).toBe(`<${ORIGIN}/api/newsletter/unsubscribe?token=tok123>`);
  });
});
