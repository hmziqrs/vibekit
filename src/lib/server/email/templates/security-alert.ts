import { renderEmail, textStyles } from "./base";
import { escapeHtml } from "#lib/utils/escape-html.ts";

export interface SecurityAlertData {
  details?: string;
  eventTime: string;
  eventType: "account_locked" | "new_device" | "password_change" | "two_factor_change";
  ipAddress?: string;
  userAgent?: string;
  userName?: string;
}

type EventType = SecurityAlertData["eventType"];

const DESCRIPTIONS: Record<EventType, string> = {
  account_locked: "Your account was locked due to multiple failed sign-in attempts.",
  new_device: "A new device signed in to your account.",
  password_change: "Your password was changed.",
  two_factor_change: "Two-factor authentication settings were changed on your account.",
};

const SUBJECTS: Record<EventType, string> = {
  account_locked: "Security alert: Account locked",
  new_device: "Security alert: New device sign-in",
  password_change: "Security alert: Password changed",
  two_factor_change: "Security alert: 2FA settings changed",
};

export function renderSecurityAlert(data: SecurityAlertData, origin = ""): { html: string; text: string } {
  const settingsUrl = `${origin}/app/settings/security`;
  const description = DESCRIPTIONS[data.eventType];
  const subject = SUBJECTS[data.eventType];

  const bodyHtml = `
    <p style="${textStyles.paragraph}">
      Hi${data.userName ? ` ${escapeHtml(data.userName)}` : ""},
    </p>
    <p style="${textStyles.paragraph}">
      We detected a security event on your account:
    </p>
    <p style="color:#ededed; font-size:15px; font-weight:600; margin:0 0 16px;">
      ${description}
    </p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;">
      <tr><td style="${textStyles.muted} padding-right:12px;">Time:</td><td style="${textStyles.paragraph} margin:0;">${escapeHtml(data.eventTime)}</td></tr>
      ${data.ipAddress ? `<tr><td style="${textStyles.muted} padding-right:12px;">IP:</td><td style="${textStyles.paragraph} margin:0;">${escapeHtml(data.ipAddress)}</td></tr>` : ""}
      ${data.details ? `<tr><td style="${textStyles.muted} padding-right:12px;">Details:</td><td style="${textStyles.paragraph} margin:0;">${escapeHtml(data.details)}</td></tr>` : ""}
    </table>
    <p style="${textStyles.paragraph}">
      If this was you, no further action is needed. If you don't recognize this activity,
      please change your password immediately and enable two-factor authentication.
    </p>
    <a href="${escapeHtml(settingsUrl)}" class="button" style="display:inline-block; padding:12px 28px; background-color:#6366f1; color:#ffffff; text-decoration:none; border-radius:8px; font-weight:600; font-size:14px;">
      Review Security Settings
    </a>
  `;

  const bodyText = `Hi${data.userName ? ` ${data.userName}` : ""},

We detected a security event on your account:
${description}

Time: ${data.eventTime}${data.ipAddress ? `\nIP: ${data.ipAddress}` : ""}${data.details ? `\nDetails: ${data.details}` : ""}

If this was you, no further action is needed. If you don't recognize this activity, please change your password immediately and enable two-factor authentication.

Review your security settings at ${settingsUrl}
`;

  return {
    html: renderEmail(subject, bodyHtml),
    text: bodyText,
  };
}
