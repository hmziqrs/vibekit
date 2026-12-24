import type { AlertRecipient } from "#lib/domains/auth/service.server.ts";
import type { EmailService } from "#lib/server/email/index.ts";
import { createLogger } from "#lib/server/logger.ts";

export type AlertSender = Pick<EmailService, "sendSecurityAlert">;

type Alert = Omit<Parameters<EmailService["sendSecurityAlert"]>[1], "eventTime" | "userName">;

const logger = createLogger("auth");

export function sendAlert(sender: AlertSender, to: AlertRecipient | undefined, alert: Alert): void {
  if (!to) return;
  sender
    .sendSecurityAlert(to.email, { ...alert, eventTime: new Date().toISOString(), userName: to.name })
    .catch((error: unknown) => logger.error("Security alert email failed", { error, userId: to.id }));
}
