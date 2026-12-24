import type { Env } from "#lib/server/env.server.ts";
import type { MailMessage } from "#lib/server/services/types.ts";
import nodemailer from "nodemailer";

const DEFAULT_FROM_NAME = "Vibekit";

export type SendResult = { ok: true } | { ok: false; responseCode: number };

export interface MailTransport {
  send(message: MailMessage, signal: AbortSignal): Promise<SendResult>;
}

export type CreateSmtpConnection = (options: ReturnType<typeof smtpOptions>) => {
  sendMail(mail: object): Promise<unknown>;
  close(): void;
};

export type MailSettings = Pick<Env, "emailFrom" | "emailReplyTo" | "smtpUrl">;

export function smtpOptions(smtpUrl: string) {
  const url = new URL(smtpUrl);
  const secure = url.protocol === "smtps:";
  const user = decodeURIComponent(url.username);
  return {
    host: url.hostname,
    port: Number(url.port) || (secure ? 465 : 587),
    secure,
    requireTLS: !secure,
    connectionTimeout: 10_000,
    socketTimeout: 30_000,
    ...(user ? { auth: { user, pass: decodeURIComponent(url.password) } } : {}),
  };
}

function aborted(signal: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    const stop = () => reject(signal.reason as Error);
    if (signal.aborted) stop();
    else signal.addEventListener("abort", stop, { once: true });
  });
}

function permanentCode(error: unknown): number | null {
  const code = (error as { responseCode?: unknown }).responseCode;
  return typeof code === "number" && code >= 500 && code < 600 ? code : null;
}

export function createSmtpTransport(
  settings: MailSettings & { smtpUrl: string },
  connect: CreateSmtpConnection = (options) => nodemailer.createTransport(options),
): MailTransport {
  return {
    async send(message, signal) {
      signal.throwIfAborted();
      const connection = connect(smtpOptions(settings.smtpUrl));
      try {
        const sending = connection.sendMail({
          from: { name: message.fromName ?? DEFAULT_FROM_NAME, address: settings.emailFrom },
          headers: message.headers,
          html: message.html,
          messageId: message.headers?.["Message-ID"],
          replyTo: settings.emailReplyTo,
          subject: message.subject,
          text: message.text,
          to: message.to,
        });
        await Promise.race([sending, aborted(signal)]);
        return { ok: true };
      } catch (error) {
        const responseCode = permanentCode(error);
        if (responseCode === null) throw error;
        return { ok: false, responseCode };
      } finally {
        connection.close();
      }
    },
  };
}

export function createDevTransport(): MailTransport {
  return {
    send({ to, subject, text, unsubscribeUrl }) {
      process.stdout.write(`${JSON.stringify({ to, subject, text, unsubscribeUrl })}\n`);
      return Promise.resolve({ ok: true });
    },
  };
}

export function createMailTransport(settings: MailSettings): MailTransport {
  const { smtpUrl } = settings;
  return smtpUrl ? createSmtpTransport({ ...settings, smtpUrl }) : createDevTransport();
}
