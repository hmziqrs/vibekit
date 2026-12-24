import { z } from "zod/v4";

export { broadcastNotificationSchema } from "#lib/validators/admin.ts";
export { notificationPreferenceSchema } from "#lib/validators/profile.ts";
export { pushSubscribeSchema, pushUnsubscribeSchema } from "#lib/validators/push.ts";

export const MAX_READ_IDS = 1000;

export const readAllSchema = z.object({
  before: z.coerce.date().optional(),
  ids: z.array(z.string()).max(MAX_READ_IDS).optional(),
});

export const NOTIFICATION_TYPES = ["info", "success", "warning", "error"] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const MAX_BULK_DELETE = 100;
