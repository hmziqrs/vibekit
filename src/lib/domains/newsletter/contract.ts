import { z } from "zod/v4";

import { email } from "#lib/validators.ts";

export const subscribeSchema = z.object({
  email,
  name: z.string().max(200).trim().optional(),
  source: z.enum(["blog", "footer", "post"]).default("blog"),
});

export type SubscribeInput = z.infer<typeof subscribeSchema>;

export const SUBSCRIBER_STATUSES = ["bounced", "confirmed", "pending", "unsubscribed"] as const;

export type SubscriberStatus = (typeof SUBSCRIBER_STATUSES)[number];
