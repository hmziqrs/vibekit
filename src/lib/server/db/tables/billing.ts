import { uuid } from "#lib/server/uuid.ts";
import { relations, sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { user } from "./auth.ts";
import { organization } from "./orgs.ts";

export const subscriptionPlan = sqliteTable(
  "subscription_plan",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    currency: text("currency", { length: 3 })
      .notNull()
      .$defaultFn(() => "usd"),
    description: text("description"),
    features: text("features"),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    interval: text("interval", { enum: ["month", "year"] }).notNull(),
    isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
    name: text("name").notNull(),
    priceInCents: integer("price_in_cents").notNull(),
    slug: text("slug").notNull().unique(),
    sortOrder: integer("sort_order").default(0).notNull(),
    stripePriceId: text("stripe_price_id"),
    taxInclusive: integer("tax_inclusive", { mode: "boolean" }).default(false).notNull(),
    taxRate: integer("tax_rate"),
    trialDays: integer("trial_days").default(0).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("subscription_plan_active_idx").on(table.isActive),
    index("subscription_plan_slug_idx").on(table.slug),
  ],
);

export const subscription = sqliteTable(
  "subscription",
  {
    canceledAt: integer("canceled_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    currentPeriodEnd: integer("current_period_end", { mode: "timestamp_ms" }).notNull(),
    currentPeriodStart: integer("current_period_start", { mode: "timestamp_ms" }).notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    metadata: text("metadata"),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "cascade",
    }),
    planId: text("plan_id")
      .notNull()
      .references(() => subscriptionPlan.id),
    status: text("status", {
      enum: ["active", "canceled", "incomplete", "past_due", "paused", "trialing"],
    })
      .notNull()
      .default("incomplete"),
    stripeCustomerId: text("stripe_customer_id"),
    stripePriceId: text("stripe_price_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    trialEnd: integer("trial_end", { mode: "timestamp_ms" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  },
  (table) => [
    index("subscription_canceled_at_idx").on(table.canceledAt),
    index("subscription_org_idx").on(table.organizationId),
    index("subscription_status_idx").on(table.status),
    index("subscription_stripe_customer_idx").on(table.stripeCustomerId),
    index("subscription_stripe_sub_idx").on(table.stripeSubscriptionId),
    uniqueIndex("subscription_stripe_sub_unique_idx").on(table.stripeSubscriptionId),
    uniqueIndex("subscription_org_live_idx")
      .on(table.organizationId)
      .where(sql`${table.organizationId} is not null and ${table.status} <> 'canceled'`),
    index("subscription_user_idx").on(table.userId),
    index("subscription_user_status_idx").on(table.userId, table.status),
  ],
);

export const subscriptionEvent = sqliteTable(
  "subscription_event",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    fromPlanId: text("from_plan_id"),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    metadata: text("metadata"),
    subscriptionId: text("subscription_id")
      .notNull()
      .references(() => subscription.id, { onDelete: "cascade" }),
    toPlanId: text("to_plan_id"),
    type: text("type", {
      enum: [
        "canceled",
        "created",
        "downgraded",
        "past_due",
        "payment_failed",
        "renewed",
        "trial_ended",
        "trial_started",
        "upgraded",
      ],
    }).notNull(),
  },
  (table) => [index("subscription_event_sub_idx").on(table.subscriptionId)],
);

export const checkoutSession = sqliteTable("checkout_session", {
  ownerKey: text("owner_key").primaryKey(),
  sessionId: text("session_id").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
});

export const usageRecord = sqliteTable(
  "usage_record",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    metricType: text("metric_type", {
      enum: ["api_calls", "requests", "seats", "storage"],
    }).notNull(),
    periodEnd: integer("period_end", { mode: "timestamp_ms" }).notNull(),
    periodStart: integer("period_start", { mode: "timestamp_ms" }).notNull(),
    quantity: integer("quantity").notNull().default(0),
    subscriptionId: text("subscription_id")
      .notNull()
      .references(() => subscription.id, { onDelete: "cascade" }),
  },
  (table) => [index("usage_record_sub_period_idx").on(table.subscriptionId, table.periodStart, table.periodEnd)],
);

export const invoice = sqliteTable(
  "invoice",
  {
    amountInCents: integer("amount_in_cents").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    currency: text("currency", { length: 3 })
      .notNull()
      .$defaultFn(() => "usd"),
    dueDate: integer("due_date", { mode: "timestamp_ms" }),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    organizationId: text("organization_id"),
    paidAt: integer("paid_at", { mode: "timestamp_ms" }),
    pdfUrl: text("pdf_url"),
    status: text("status", {
      enum: ["draft", "open", "paid", "refunding", "uncollectible", "void"],
    })
      .notNull()
      .default("draft"),
    stripeInvoiceId: text("stripe_invoice_id"),
    subscriptionId: text("subscription_id").references(() => subscription.id, {
      onDelete: "set null",
    }),
    taxAmountInCents: integer("tax_amount_in_cents").default(0),
    userId: text("user_id"),
  },
  (table) => [
    index("invoice_paid_at_idx").on(table.paidAt),
    index("invoice_stripe_idx").on(table.stripeInvoiceId),
    uniqueIndex("invoice_stripe_unique_idx").on(table.stripeInvoiceId),
    index("invoice_status_idx").on(table.status),
    index("invoice_user_idx").on(table.userId),
    index("invoice_user_status_idx").on(table.userId, table.status),
    index("invoice_org_idx").on(table.organizationId),
  ],
);

export const paymentMethod = sqliteTable(
  "payment_method",
  {
    brand: text("brand"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    expiryMonth: integer("expiry_month"),
    expiryYear: integer("expiry_year"),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    isDefault: integer("is_default", { mode: "boolean" }).default(false).notNull(),
    last4: text("last4"),
    stripePaymentMethodId: text("stripe_payment_method_id").notNull(),
    type: text("type", { enum: ["bank_transfer", "card"] }).notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  },
  (table) => [
    index("payment_method_stripe_idx").on(table.stripePaymentMethodId),
    uniqueIndex("payment_method_stripe_unique_idx").on(table.stripePaymentMethodId),
    index("payment_method_user_idx").on(table.userId),
  ],
);

export const coupon = sqliteTable("coupon", {
  active: integer("active", { mode: "boolean" }).default(true).notNull(),
  code: text("code").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  currency: text("currency", { length: 3 })
    .notNull()
    .$defaultFn(() => "usd"),
  duration: text("duration", { enum: ["forever", "once", "repeating"] })
    .notNull()
    .default("once"),
  durationInMonths: integer("duration_in_months"),
  id: text("id")
    .primaryKey()
    .$defaultFn(() => uuid()),
  maxRedemptions: integer("max_redemptions"),
  name: text("name").notNull(),
  percentOff: integer("percent_off").notNull(),
  redeemBy: integer("redeem_by", { mode: "timestamp_ms" }),
  stripeCouponId: text("stripe_coupon_id"),
  timesRedeemed: integer("times_redeemed").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdate(() => new Date())
    .notNull(),
  valid: integer("valid", { mode: "boolean" }).default(true).notNull(),
});

export const couponRedemption = sqliteTable(
  "coupon_redemption",
  {
    couponId: text("coupon_id")
      .notNull()
      .references(() => coupon.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.couponId, table.userId] })],
);

export const subscriptionPlanRelations = relations(subscriptionPlan, ({ many }) => ({
  subscriptions: many(subscription),
}));

export const subscriptionRelations = relations(subscription, ({ many, one }) => ({
  events: many(subscriptionEvent),
  invoices: many(invoice),
  organization: one(organization, {
    fields: [subscription.organizationId],
    references: [organization.id],
  }),
  plan: one(subscriptionPlan, { fields: [subscription.planId], references: [subscriptionPlan.id] }),
  usageRecords: many(usageRecord),
  user: one(user, { fields: [subscription.userId], references: [user.id] }),
}));

export const subscriptionEventRelations = relations(subscriptionEvent, ({ one }) => ({
  subscription: one(subscription, {
    fields: [subscriptionEvent.subscriptionId],
    references: [subscription.id],
  }),
}));

export const usageRecordRelations = relations(usageRecord, ({ one }) => ({
  subscription: one(subscription, {
    fields: [usageRecord.subscriptionId],
    references: [subscription.id],
  }),
}));

export const invoiceRelations = relations(invoice, ({ one }) => ({
  subscription: one(subscription, {
    fields: [invoice.subscriptionId],
    references: [subscription.id],
  }),
}));

export const paymentMethodRelations = relations(paymentMethod, ({ one }) => ({
  user: one(user, { fields: [paymentMethod.userId], references: [user.id] }),
}));

export const stripeWebhookEvent = sqliteTable(
  "stripe_webhook_event",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    errorMessage: text("error_message"),
    eventId: text("event_id").notNull().unique(),
    eventType: text("event_type").notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    nextRetryAt: integer("next_retry_at", { mode: "timestamp_ms" }),
    processedAt: integer("processed_at", { mode: "timestamp_ms" }),
    retryCount: integer("retry_count").notNull().default(0),
    status: text("status", { enum: ["failed", "pending", "processed", "retrying", "unhandled"] })
      .notNull()
      .default("pending"),
  },
  (table) => [index("stripe_webhook_status_next_retry_idx").on(table.status, table.nextRetryAt)],
);

export const webhookEndpoint = sqliteTable(
  "webhook_endpoint",
  {
    active: integer("active", { mode: "boolean" }).default(true).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    description: text("description"),
    events: text("events", { mode: "json" }).$type<string[]>().notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    secret: text("secret").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    url: text("url").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("webhook_endpoint_user_idx").on(table.userId),
    index("webhook_endpoint_active_idx").on(table.active),
  ],
);

export const webhookEndpointRelations = relations(webhookEndpoint, ({ one }) => ({
  user: one(user, { fields: [webhookEndpoint.userId], references: [user.id] }),
}));

export const webhookDelivery = sqliteTable(
  "webhook_delivery",
  {
    attemptCount: integer("attempt_count").default(0).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    endpointId: text("endpoint_id")
      .notNull()
      .references(() => webhookEndpoint.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    nextRetryAt: integer("next_retry_at", { mode: "timestamp_ms" }),
    payload: text("payload", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    responseBody: text("response_body"),
    status: text("status", { enum: ["failed", "pending", "retrying", "success"] })
      .default("pending")
      .notNull(),
    statusCode: integer("status_code"),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
  },
  (table) => [
    index("webhook_delivery_endpoint_idx").on(table.endpointId),
    index("webhook_delivery_status_idx").on(table.status, table.createdAt),
    index("webhook_delivery_event_type_idx").on(table.eventType, table.createdAt),
  ],
);

export const webhookDeliveryRelations = relations(webhookDelivery, ({ one }) => ({
  endpoint: one(webhookEndpoint, {
    fields: [webhookDelivery.endpointId],
    references: [webhookEndpoint.id],
  }),
}));

export const integration = sqliteTable(
  "integration",
  {
    accessToken: text("access_token").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    externalAccountId: text("external_account_id"),
    id: text("id")
      .primaryKey()
      .notNull()
      .$defaultFn(() => uuid()),
    lastError: text("last_error"),
    lastSyncedAt: integer("last_synced_at", { mode: "timestamp_ms" }),
    metadata: text("metadata", { mode: "json" }).$type<Record<string, unknown>>(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "cascade",
    }),
    provider: text("provider").notNull(),
    refreshToken: text("refresh_token"),
    scopes: text("scopes", { mode: "json" }).$type<string[]>().notNull().default([]),
    status: text("status", { mode: "text" }).notNull().default("active"),
    tokenExpiresAt: integer("token_expires_at", { mode: "timestamp_ms" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("integration_user_idx").on(table.userId),
    index("integration_org_idx").on(table.organizationId),
    index("integration_provider_idx").on(table.provider, table.status),
  ],
);

export const integrationRelations = relations(integration, ({ one }) => ({
  organization: one(organization, {
    fields: [integration.organizationId],
    references: [organization.id],
  }),
  user: one(user, {
    fields: [integration.userId],
    references: [user.id],
  }),
}));
