import type { EmailClient, EmailResult, MailMessage } from "#lib/server/services/types.ts";

import { renderAccountDeleted, type AccountDeletedData } from "./templates/account-deleted.ts";
import { renderAccountSuspended, type AccountSuspendedData } from "./templates/account-suspended.ts";
import {
  renderPaymentFailed,
  renderPaymentSucceeded,
  type PaymentSucceededData,
  renderPlanChanged,
  type PlanChangedData,
  renderSubscriptionCanceled,
  renderTrialEndingSoon,
} from "./templates/billing.ts";
import { renderCommentNotification, type CommentNotificationData } from "./templates/comment-notification.ts";
import { renderContactNotification, type ContactNotificationData } from "./templates/contact-notification.ts";
import { renderEmailVerification } from "./templates/email-verification.ts";
import { renderNewsletterConfirm } from "./templates/newsletter-confirm.ts";
import { renderPasswordReset } from "./templates/password-reset.ts";
import { renderSecurityAlert, type SecurityAlertData } from "./templates/security-alert.ts";
import { renderTeamInvite, type TeamInviteData } from "./templates/team-invite.ts";
import { renderWelcome } from "./templates/welcome.ts";

export class EmailService {
  private readonly client: EmailClient;
  private readonly origin: string;

  constructor(client: EmailClient, origin: string) {
    this.client = client;
    this.origin = origin;
  }

  private dispatch({ html, text, ...message }: Omit<MailMessage, "locale">): Promise<EmailResult> {
    return this.client.send({
      locale: "en",
      ...message,
      html: html.replaceAll('href="/', `href="${this.origin}/`),
      text: text.replaceAll(" at /app/", ` at ${this.origin}/app/`),
    });
  }

  async sendNewsletterConfirmation(
    email: string,
    confirmUrl: string,
    options?: { unsubscribeToken?: string; locale?: string | undefined },
  ): Promise<void> {
    const { html, text } = renderNewsletterConfirm(confirmUrl);
    const endpoint = `${this.origin}/api/newsletter/unsubscribe`;
    const locale = options?.locale ? `&locale=${options.locale}` : "";
    const unsubscribeUrl = options?.unsubscribeToken
      ? `${endpoint}?token=${options.unsubscribeToken}${locale}`
      : endpoint;
    await this.dispatch({
      fromName: "Vibekit Blog",
      headers: {
        "List-Unsubscribe": `<${unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
      html,
      subject: "Confirm your subscription to Vibekit Blog",
      text,
      to: email,
      unsubscribeUrl,
    });
  }

  async sendPasswordReset(email: string, resetUrl: string, userName?: string): Promise<EmailResult> {
    const { html, text } = renderPasswordReset(resetUrl, userName);
    return this.dispatch({
      html,
      subject: "Reset your Vibekit password",
      text,
      to: email,
    });
  }

  async sendEmailVerification(email: string, verifyUrl: string, userName?: string): Promise<EmailResult> {
    const { html, text } = renderEmailVerification(verifyUrl, userName);
    return this.dispatch({
      html,
      subject: "Verify your email address",
      text,
      to: email,
    });
  }

  async sendContactNotification(data: ContactNotificationData, to: string = data.email): Promise<EmailResult> {
    const { html, text } = renderContactNotification(data);
    return this.dispatch({
      html,
      subject: `Contact: ${data.subject}`,
      text,
      to,
    });
  }

  async sendWelcome(email: string, userName: string): Promise<EmailResult> {
    const { html, text } = renderWelcome(userName);
    return this.dispatch({
      html,
      subject: "Welcome to Vibekit!",
      text,
      to: email,
    });
  }

  async sendPaymentFailed(
    email: string,
    data: { planName: string; retryDate?: string; userName: string },
  ): Promise<EmailResult> {
    const { html, text } = renderPaymentFailed(data.userName, data.planName, data.retryDate);
    return this.dispatch({
      html,
      subject: "Payment failed: action required",
      text,
      to: email,
    });
  }

  async sendPaymentSucceeded(email: string, data: PaymentSucceededData): Promise<EmailResult> {
    const { html, text } = renderPaymentSucceeded(data);
    return this.dispatch({
      html,
      subject: `Payment receipt: ${data.amount}`,
      text,
      to: email,
    });
  }

  async sendSubscriptionCanceled(
    email: string,
    data: { endDate: string; planName: string; userName: string },
  ): Promise<EmailResult> {
    const { html, text } = renderSubscriptionCanceled(data.userName, data.planName, data.endDate);
    return this.dispatch({
      html,
      subject: "Subscription canceled",
      text,
      to: email,
    });
  }

  async sendTrialEndingSoon(
    email: string,
    data: { planName: string; trialEndDate: string; userName: string },
  ): Promise<EmailResult> {
    const { html, text } = renderTrialEndingSoon(data.userName, data.planName, data.trialEndDate);
    return this.dispatch({
      html,
      subject: `Your ${data.planName} trial ends soon`,
      text,
      to: email,
    });
  }

  async sendPlanChanged(email: string, data: PlanChangedData): Promise<EmailResult> {
    const { html, text } = renderPlanChanged(data);
    return this.dispatch({
      html,
      subject: `Subscription updated: ${data.newPlanName}`,
      text,
      to: email,
    });
  }

  async sendSecurityAlert(email: string, data: SecurityAlertData): Promise<EmailResult> {
    const { html, text } = renderSecurityAlert(data, this.origin);
    const subject = `Security alert: ${data.eventType.replace(/_/g, " ")}`;
    return this.dispatch({
      fromName: "Vibekit Security",
      html,
      subject,
      text,
      to: email,
    });
  }

  async sendAccountSuspended(email: string, data: AccountSuspendedData): Promise<EmailResult> {
    const { html, text } = renderAccountSuspended(data);
    const subject = data.expiresAt ? "Your account has been temporarily suspended" : "Your account has been suspended";
    return this.dispatch({
      html,
      subject,
      text,
      to: email,
    });
  }

  async sendTeamInvite(email: string, data: TeamInviteData): Promise<EmailResult> {
    const { html, text } = renderTeamInvite(data);
    const subject = `${data.inviterName} invited you to join ${data.organizationName}`;
    return this.dispatch({
      html,
      subject,
      text,
      to: email,
    });
  }

  async sendAccountDeleted(email: string, data: AccountDeletedData): Promise<EmailResult> {
    const { html, text } = renderAccountDeleted(data);
    return this.dispatch({
      html,
      subject: "Your account has been deleted",
      text,
      to: email,
    });
  }

  async sendCommentNotification(email: string, data: CommentNotificationData): Promise<EmailResult> {
    const { html, text } = renderCommentNotification(data);
    return this.dispatch({
      fromName: "Vibekit Blog",
      html,
      subject: `New comment on "${data.postTitle}"`,
      text,
      to: email,
    });
  }
}

export function createEmailService(client: EmailClient, origin: string): EmailService {
  return new EmailService(client, origin);
}
