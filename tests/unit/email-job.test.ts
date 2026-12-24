import { describe, expect, it, mock } from "bun:test";

import type { MailTransport } from "#lib/server/email/transport.server.ts";
import { platformJobs, sendEmailJob } from "#lib/server/jobs/platform-jobs.server.ts";
import { PermanentJobError } from "#lib/server/queue/queue.server.ts";
import type { EmailResult } from "#lib/server/services/types.ts";

const mail = {
  to: "user@example.test",
  locale: "en",
  subject: "Hello",
  html: "<p>Hello</p>",
  text: "Hello",
};
const env = { emailFrom: "noreply@vibekit.link" };
const DELIVERED: EmailResult = { ok: true, delivered: [mail.to] };

function transport(result: () => Promise<EmailResult> = () => Promise.resolve(DELIVERED)) {
  const send = mock((_message: Parameters<MailTransport["send"]>[0]) => result());
  return { send, client: { send } as unknown as MailTransport };
}

function run(payload: unknown, client: MailTransport) {
  return sendEmailJob(
    { jobId: "job-1", payload: payload as Record<string, unknown>, signal: new AbortController().signal },
    env,
    client,
  );
}

describe("email.send job", () => {
  it("sends the queued message", async () => {
    const mailer = transport();

    await run(mail, mailer.client);

    expect(mailer.send).toHaveBeenCalledTimes(1);
    expect(mailer.send.mock.calls[0]?.[0]).toMatchObject(mail);
  });

  it("fails the job when the send is refused", async () => {
    const mailer = transport(() => Promise.resolve({ ok: false, reason: "refused" }));

    await expect(run(mail, mailer.client)).rejects.toBeInstanceOf(PermanentJobError);
  });

  it("has no handler for an unknown job type", () => {
    expect(platformJobs.handlers["email.send"]).toBeDefined();
    expect(platformJobs.handlers["unknown_type"]).toBeUndefined();
  });

  it("succeeds when the send reports no delivered address", async () => {
    const mailer = transport(() => Promise.resolve({ ok: true, delivered: [] }));

    await expect(run(mail, mailer.client)).resolves.toBeUndefined();
  });

  it("passes on an exception from the transport", async () => {
    const mailer = transport(() => Promise.reject(new Error("connection reset")));

    await expect(run(mail, mailer.client)).rejects.toThrow("connection reset");
  });
});

describe("email.send payload", () => {
  it("accepts a well formed message", async () => {
    const mailer = transport();

    await expect(run(mail, mailer.client)).resolves.toBeUndefined();
  });

  it("accepts every optional field", async () => {
    const mailer = transport();
    const full = { ...mail, fromName: "Vibekit", unsubscribeUrl: "https://vibekit.link/u", headers: { "X-A": "b" } };

    await run(full, mailer.client);

    expect(mailer.send.mock.calls[0]?.[0]).toMatchObject({
      fromName: "Vibekit",
      unsubscribeUrl: "https://vibekit.link/u",
      headers: { "X-A": "b" },
    });
  });

  it.each([
    ["missing required fields", { to: "user@example.test" }],
    ["another message shape", { type: "unknown", payload: {} }],
    ["a payload that is not an object", "not a message"],
  ])("rejects %s without sending", async (_name, payload) => {
    const mailer = transport();

    await expect(run(payload, mailer.client)).rejects.toThrow();
    expect(mailer.send).not.toHaveBeenCalled();
  });
});
