import { notification_comment_approved_body } from "#lib/paraglide/messages/notification_comment_approved_body.js";
import { notification_comment_approved_title } from "#lib/paraglide/messages/notification_comment_approved_title.js";
import { notification_comment_new_body } from "#lib/paraglide/messages/notification_comment_new_body.js";
import { notification_comment_new_title } from "#lib/paraglide/messages/notification_comment_new_title.js";
import { notification_invitation_accepted_body } from "#lib/paraglide/messages/notification_invitation_accepted_body.js";
import { notification_invitation_accepted_title } from "#lib/paraglide/messages/notification_invitation_accepted_title.js";
import { notification_member_removed_body } from "#lib/paraglide/messages/notification_member_removed_body.js";
import { notification_member_removed_title } from "#lib/paraglide/messages/notification_member_removed_title.js";
import { notification_ownership_body } from "#lib/paraglide/messages/notification_ownership_body.js";
import { notification_ownership_title } from "#lib/paraglide/messages/notification_ownership_title.js";
import { notification_role_changed_body } from "#lib/paraglide/messages/notification_role_changed_body.js";
import { notification_role_changed_title } from "#lib/paraglide/messages/notification_role_changed_title.js";
import { role_admin } from "#lib/paraglide/messages/role_admin.js";
import { role_member } from "#lib/paraglide/messages/role_member.js";
import { role_owner } from "#lib/paraglide/messages/role_owner.js";
import { role_viewer } from "#lib/paraglide/messages/role_viewer.js";
import type { Locale } from "#lib/paraglide/runtime.js";

import { notificationContentSchema, type NotificationContent } from "./contract.ts";

interface StoredText {
  body: string | null;
  metadata?: string | null;
  title: string;
}

interface Text {
  body: string | null;
  title: string;
}

type Options = { locale?: Locale };
type Kind = NotificationContent["kind"];
type Renderers = { [K in Kind]: (content: Extract<NotificationContent, { kind: K }>, options: Options) => Text };

const roleLabels = { admin: role_admin, member: role_member, owner: role_owner, viewer: role_viewer };

const isolate = (value: string) => `\u2068${value}\u2069`;

const renderers: Renderers = {
  comment_approved: (_content, options) => ({
    body: notification_comment_approved_body({}, options),
    title: notification_comment_approved_title({}, options),
  }),
  comment_new: ({ params }, options) => ({
    body: notification_comment_new_body({ post: isolate(params.post) }, options),
    title: notification_comment_new_title({}, options),
  }),
  org_invitation_accepted: ({ params }, options) => ({
    body: notification_invitation_accepted_body(
      { name: isolate(params.name), organization: isolate(params.organization) },
      options,
    ),
    title: notification_invitation_accepted_title({}, options),
  }),
  org_member_removed: ({ params }, options) => ({
    body: notification_member_removed_body({ organization: isolate(params.organization) }, options),
    title: notification_member_removed_title({}, options),
  }),
  org_ownership_transferred: ({ params }, options) => ({
    body: notification_ownership_body({ organization: isolate(params.organization) }, options),
    title: notification_ownership_title({}, options),
  }),
  org_role_changed: ({ params }, options) => ({
    body: notification_role_changed_body(
      {
        from: roleLabels[params.from]({}, options),
        organization: isolate(params.organization),
        to: roleLabels[params.to]({}, options),
      },
      options,
    ),
    title: notification_role_changed_title({}, options),
  }),
};

function parseContent(metadata: string): NotificationContent | undefined {
  try {
    return notificationContentSchema.safeParse(JSON.parse(metadata)).data;
  } catch {
    return undefined;
  }
}

function render<K extends Kind>(
  content: Extract<NotificationContent, { kind: K }> & { kind: K },
  options: Options,
): Text {
  return renderers[content.kind](content, options);
}

export function notificationText({ body, metadata, title }: StoredText, options: Options = {}): Text {
  const content = metadata ? parseContent(metadata) : undefined;
  return content ? render(content, options) : { body, title };
}
