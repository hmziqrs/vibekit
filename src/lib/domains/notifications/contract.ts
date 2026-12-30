import { z } from "zod/v4";

const SAME_ORIGIN_PATH = /^\/(?![/\\])[^\\\s]*$/;

export function isSameOriginPath(link: string): boolean {
  return SAME_ORIGIN_PATH.test(link);
}

export const broadcastNotificationSchema = z.object({
  body: z.string().trim().max(1000).optional(),
  link: z.string().trim().max(2000).refine(isSameOriginPath, "Link must be a path on this site").optional(),
  target: z.enum(["all", "admins"]),
  title: z.string().trim().min(1, "Title is required").max(200),
  type: z.enum(["error", "info", "success", "warning"]).default("info"),
});

export const notificationPreferenceSchema = z.object({
  channel: z.enum(["email", "in_app", "push"]),
  enabled: z.boolean(),
  type: z.enum(["broadcast", "comment", "general", "mention"]),
});

export const pushSubscribeSchema = z.object({
  auth: z.string().min(1, "auth key is required").max(200),
  endpoint: z.string().trim().min(1, "endpoint is required").max(500).url("Invalid endpoint URL"),
  p256dh: z.string().min(1, "p256dh key is required").max(200),
});

export const pushUnsubscribeSchema = z.object({
  endpoint: z.string().trim().min(1, "endpoint is required").max(500),
});

export const MAX_READ_IDS = 1000;

export const readAllSchema = z.object({
  before: z.coerce.date().optional(),
  ids: z.array(z.string()).max(MAX_READ_IDS).optional(),
});

export const NOTIFICATION_TYPES = ["info", "success", "warning", "error"] as const;

export const MAX_BULK_DELETE = 100;

const role = z.enum(["owner", "admin", "member", "viewer"]);
const inOrganization = z.object({ organization: z.string() });

export const notificationContentSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("org_role_changed"), params: inOrganization.extend({ from: role, to: role }) }),
  z.object({ kind: z.literal("org_member_removed"), params: inOrganization }),
  z.object({ kind: z.literal("org_ownership_transferred"), params: inOrganization }),
  z.object({ kind: z.literal("org_invitation_accepted"), params: inOrganization.extend({ name: z.string() }) }),
  z.object({ kind: z.literal("comment_new"), params: z.object({ post: z.string() }) }),
  z.object({ kind: z.literal("comment_approved") }),
]);

export type NotificationContent = z.infer<typeof notificationContentSchema>;
