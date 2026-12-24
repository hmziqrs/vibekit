import { afterAll, describe, expect, it, spyOn } from "bun:test";

import { job } from "#lib/server/db/tables/jobs.ts";
import { createEmailService } from "#lib/server/email/index.ts";
import { createQueuedEmailClient } from "#lib/server/email/queued-client.server.ts";
import { createDevTransport, createSmtpTransport, smtpOptions } from "#lib/server/email/transport.server.ts";
import { sendEmailJob } from "#lib/server/jobs/platform-jobs.server.ts";
import { PermanentJobError } from "#lib/server/queue/queue.server.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const temporary = temporaryDatabase();
afterAll(temporary.remove);

const message = { to: "reader@example.test", locale: "en", subject: "Hi", text: "Body", html: "<p>Body</p>" };
const signal = new AbortController().signal;

describe("outgoing mail", () => {
  it("writes one JSON line in development", async () => {
    const write = spyOn(process.stdout, "write").mockImplementation(() => true);
    await createDevTransport().send({ ...message, unsubscribeUrl: "https://vibekit.link/u" }, signal);
    const lines = write.mock.calls.map((call) => String(call[0]));
    write.mockRestore();
    expect(lines).toEqual([
      `${JSON.stringify({ to: message.to, subject: "Hi", text: "Body", unsubscribeUrl: "https://vibekit.link/u" })}\n`,
    ]);
  });

  it("queues unsubscribe links that start with ORIGIN", async () => {
    const service = createEmailService(createQueuedEmailClient(temporary.db), "https://vibekit.link");
    await service.sendNewsletterConfirmation("reader@example.test", "https://vibekit.link/c", {
      unsubscribeToken: "abc",
    });
    const [row] = temporary.db.select().from(job).all();
    expect(row?.name).toBe("email.send");
    expect(row?.payload).toMatchObject({
      fromName: "Vibekit Blog",
      headers: {
        "List-Unsubscribe": "<https://vibekit.link/api/newsletter/unsubscribe?token=abc>",
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
      unsubscribeUrl: "https://vibekit.link/api/newsletter/unsubscribe?token=abc",
    });
  });

  it("sets From, Reply-To and a Message-ID from the job id", async () => {
    const sent: Record<string, unknown>[] = [];
    const settings = {
      smtpUrl: "smtp://mail.example.test",
      emailFrom: "noreply@vibekit.link",
      emailReplyTo: "r@x.test",
    };
    const transport = createSmtpTransport(settings, () => ({
      sendMail: (mail) => {
        sent.push(mail as Record<string, unknown>);
        return Promise.resolve();
      },
      close: () => {},
    }));
    await sendEmailJob({ jobId: "job-1", payload: message, signal }, settings, transport);
    expect(sent[0]).toMatchObject({
      from: { name: "Vibekit", address: "noreply@vibekit.link" },
      messageId: "<job-1@vibekit.link>",
      replyTo: "r@x.test",
    });
  });

  it("uses STARTTLS for smtp and TLS for smtps with the stated timeouts", () => {
    expect(smtpOptions("smtp://u%40x:p@host")).toMatchObject({
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: "u@x", pass: "p" },
      connectionTimeout: 10_000,
      socketTimeout: 30_000,
    });
    expect(smtpOptions("smtps://host")).toMatchObject({ port: 465, secure: true });
  });

  it("does not retry a permanent SMTP error and throws for a temporary one", async () => {
    const failing = (responseCode: number) =>
      createSmtpTransport({ smtpUrl: "smtp://h", emailFrom: "a@b.test", emailReplyTo: undefined }, () => ({
        sendMail: () => Promise.reject(Object.assign(new Error("no"), { responseCode })),
        close: () => {},
      }));
    const run = { jobId: "1", payload: message, signal };
    await expect(sendEmailJob(run, { emailFrom: "a@b.test" }, failing(550))).rejects.toBeInstanceOf(PermanentJobError);
    await expect(sendEmailJob(run, { emailFrom: "a@b.test" }, failing(451))).rejects.toThrow("no");
  });
});
