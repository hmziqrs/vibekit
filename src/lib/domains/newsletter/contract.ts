export { subscribeSchema, type SubscribeInput } from "#lib/validators/newsletter.ts";

export const SUBSCRIBER_STATUSES = ["bounced", "confirmed", "pending", "unsubscribed"] as const;

export type SubscriberStatus = (typeof SUBSCRIBER_STATUSES)[number];
