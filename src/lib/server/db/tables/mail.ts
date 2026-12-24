import { uuid } from "#lib/server/uuid.ts";
import { relations, sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { user } from "./auth.ts";

export const contactSubmission = sqliteTable(
  "contact_submission",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    email: text("email").notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    message: text("message").notNull(),
    name: text("name").notNull(),
    subject: text("subject").notNull(),
    type: text("type").default("general"),
  },
  (table) => [index("contact_submission_created_idx").on(table.createdAt)],
);

export const newsletterSubscriber = sqliteTable(
  "newsletter_subscriber",
  {
    confirmationToken: text("confirmation_token").notNull().unique(),
    confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    email: text("email").notNull().unique(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    ipAddress: text("ip_address"),
    name: text("name"),
    source: text("source").default("blog"),
    status: text("status", {
      enum: ["bounced", "confirmed", "pending", "unsubscribed"],
    })
      .default("pending")
      .notNull(),
    unsubscribeToken: text("unsubscribe_token")
      .notNull()
      .unique()
      .$defaultFn(() => uuid()),
    unsubscribedAt: integer("unsubscribed_at", { mode: "timestamp_ms" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("newsletter_subscriber_status_idx").on(table.status),
    index("newsletter_subscriber_email_idx").on(table.email),
    index("newsletter_subscriber_token_idx").on(table.confirmationToken),
  ],
);

export const waitlistEntry = sqliteTable(
  "waitlist_entry",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    email: text("email").notNull().unique(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    ipAddress: text("ip_address"),
  },
  (table) => [index("waitlist_entry_created_idx").on(table.createdAt)],
);

export const notification = sqliteTable(
  "notification",
  {
    archivedAt: integer("archived_at", { mode: "timestamp_ms" }),
    body: text("body"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    entityId: text("entity_id"),
    entityType: text("entity_type"),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    link: text("link"),
    metadata: text("metadata"),
    readAt: integer("read_at", { mode: "timestamp_ms" }),
    title: text("title").notNull(),
    type: text("type", { enum: ["error", "info", "success", "warning"] })
      .default("info")
      .notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("notification_user_read_idx").on(table.userId, table.readAt),
    index("notification_user_archived_idx").on(table.userId, table.archivedAt),
  ],
);

export const notificationRelations = relations(notification, ({ one }) => ({
  user: one(user, {
    fields: [notification.userId],
    references: [user.id],
  }),
}));

export const notificationPreference = sqliteTable(
  "notification_preference",
  {
    channel: text("channel", { enum: ["email", "in_app", "push"] }).notNull(),
    enabled: integer("enabled", { mode: "boolean" }).default(true).notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    type: text("type").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [uniqueIndex("notification_pref_user_type_idx").on(table.userId, table.type, table.channel)],
);

export const notificationPreferenceRelations = relations(notificationPreference, ({ one }) => ({
  user: one(user, {
    fields: [notificationPreference.userId],
    references: [user.id],
  }),
}));

export const pushSubscription = sqliteTable(
  "push_subscription",
  {
    auth: text("auth").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    endpoint: text("endpoint").notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    p256dh: text("p256dh").notNull(),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("push_sub_user_idx").on(table.userId), uniqueIndex("push_sub_endpoint_idx").on(table.endpoint)],
);

export const pushSubscriptionRelations = relations(pushSubscription, ({ one }) => ({
  user: one(user, { fields: [pushSubscription.userId], references: [user.id] }),
}));

export const announcement = sqliteTable(
  "announcement",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    endsAt: integer("ends_at", { mode: "timestamp_ms" }),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
    message: text("message").notNull(),
    startsAt: integer("starts_at", { mode: "timestamp_ms" }),
    type: text("type", { enum: ["critical", "info", "warning"] })
      .default("info")
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("announcement_active_idx").on(table.isActive)],
);

export const announcementRelations = relations(announcement, ({ one }) => ({
  creator: one(user, {
    fields: [announcement.createdBy],
    references: [user.id],
    relationName: "announcementCreator",
  }),
}));
