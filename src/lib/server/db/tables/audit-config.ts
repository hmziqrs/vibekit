import { uuid } from "#lib/server/uuid.ts";
import { relations, sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth.ts";
import { blogPost } from "./blog.ts";

export const auditLog = sqliteTable(
  "audit_log",
  {
    action: text("action").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    entityId: text("entity_id").notNull(),
    entityType: text("entity_type").notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    metadata: text("metadata"),
    userId: text("user_id"),
  },
  (table) => [index("audit_log_action_created_idx").on(table.action, table.createdAt)],
);

export const auditLogRelations = relations(auditLog, ({ one }) => ({
  user: one(user, { fields: [auditLog.userId], references: [user.id] }),
}));

export const systemConfig = sqliteTable("system_config", {
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  description: text("description"),
  environment: text("environment"),
  id: text("id")
    .primaryKey()
    .$defaultFn(() => uuid()),
  key: text("key").notNull().unique(),
  type: text("type", { enum: ["boolean", "json", "string"] })
    .default("string")
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdate(() => new Date())
    .notNull(),
  updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
  value: text("value").notNull(),
});

export const systemConfigRelations = relations(systemConfig, ({ one }) => ({
  updater: one(user, {
    fields: [systemConfig.updatedBy],
    references: [user.id],
    relationName: "configUpdater",
  }),
}));

export const configVersion = sqliteTable(
  "config_version",
  {
    changedBy: text("changed_by").references(() => user.id, { onDelete: "set null" }),
    configKey: text("config_key").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    environment: text("environment"),
    id: text("id")
      .primaryKey()
      .notNull()
      .$defaultFn(() => uuid()),
    newValue: text("new_value"),
    oldValue: text("old_value"),
  },
  (table) => [
    index("config_version_key_idx").on(table.configKey),
    index("config_version_created_idx").on(table.createdAt),
  ],
);

export const featureFlag = sqliteTable(
  "feature_flag",
  {
    cohortRules: text("cohort_rules", { mode: "json" }).$type<Record<string, unknown>>().default({}),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    dependencies: text("dependencies", { mode: "json" }).$type<string[]>().default([]),
    description: text("description"),
    enabled: integer("enabled", { mode: "boolean" }).default(false).notNull(),
    environment: text("environment"),
    id: text("id")
      .primaryKey()
      .notNull()
      .$defaultFn(() => uuid()),
    key: text("key").notNull().unique(),
    killSwitch: integer("kill_switch", { mode: "boolean" }).default(false).notNull(),
    name: text("name").notNull(),
    rolloutPercentage: integer("rollout_percentage").default(0).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("feature_flag_key_idx").on(table.key), index("feature_flag_enabled_idx").on(table.enabled)],
);

export const abExperiment = sqliteTable(
  "ab_experiment",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    description: text("description"),
    endDate: integer("end_date", { mode: "timestamp_ms" }),
    id: text("id")
      .primaryKey()
      .notNull()
      .$defaultFn(() => uuid()),
    key: text("key").notNull().unique(),
    name: text("name").notNull(),
    startDate: integer("start_date", { mode: "timestamp_ms" }),
    status: text("status", { enum: ["draft", "running", "paused", "completed", "archived"] })
      .default("draft")
      .notNull(),
    targetMetric: text("target_metric").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
    winningVariantId: text("winning_variant_id"),
  },
  (table) => [index("ab_experiment_key_idx").on(table.key), index("ab_experiment_status_idx").on(table.status)],
);

export const abVariant = sqliteTable(
  "ab_variant",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    description: text("description"),
    experimentId: text("experiment_id")
      .notNull()
      .references(() => abExperiment.id, { onDelete: "cascade" }),
    id: text("id")
      .primaryKey()
      .notNull()
      .$defaultFn(() => uuid()),
    isControl: integer("is_control", { mode: "boolean" }).default(false).notNull(),
    name: text("name").notNull(),
    payload: text("payload", { mode: "json" }).$type<Record<string, unknown>>().default({}),
    trafficPercentage: integer("traffic_percentage").default(50).notNull(),
  },
  (table) => [index("ab_variant_experiment_idx").on(table.experimentId)],
);

export const abAssignment = sqliteTable(
  "ab_assignment",
  {
    assignedAt: integer("assigned_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    experimentId: text("experiment_id")
      .notNull()
      .references(() => abExperiment.id, { onDelete: "cascade" }),
    id: text("id")
      .primaryKey()
      .notNull()
      .$defaultFn(() => uuid()),
    sessionId: text("session_id"),
    userId: text("user_id"),
    variantId: text("variant_id")
      .notNull()
      .references(() => abVariant.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("ab_assignment_experiment_idx").on(table.experimentId),
    index("ab_assignment_user_idx").on(table.userId),
    index("ab_assignment_session_idx").on(table.sessionId),
  ],
);

export const abEvent = sqliteTable(
  "ab_event",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    eventName: text("event_name").notNull(),
    eventType: text("event_type").notNull(),
    eventValue: integer("event_value"),
    experimentId: text("experiment_id")
      .notNull()
      .references(() => abExperiment.id, { onDelete: "cascade" }),
    id: text("id")
      .primaryKey()
      .notNull()
      .$defaultFn(() => uuid()),
    metadata: text("metadata", { mode: "json" }).$type<Record<string, unknown>>().default({}),
    sessionId: text("session_id"),
    userId: text("user_id"),
    variantId: text("variant_id")
      .notNull()
      .references(() => abVariant.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("ab_event_experiment_idx").on(table.experimentId),
    index("ab_event_type_idx").on(table.eventType),
    index("ab_event_created_idx").on(table.createdAt),
  ],
);

export const blogPostView = sqliteTable(
  "blog_post_view",
  {
    country: text("country"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    isCompleted: integer("is_completed", { mode: "boolean" }).default(false).notNull(),
    postId: text("post_id")
      .notNull()
      .references(() => blogPost.id, { onDelete: "cascade" }),
    readTime: integer("read_time"),
    readingProgress: integer("reading_progress").default(0).notNull(),
    referrer: text("referrer"),
    referrerDomain: text("referrer_domain"),
    userAgent: text("user_agent"),
    visitorHash: text("visitor_hash").notNull(),
  },
  (table) => [
    index("blog_post_view_post_created_idx").on(table.postId, table.createdAt),
    index("blog_post_view_post_visitor_idx").on(table.postId, table.visitorHash),
  ],
);

export const blogPostViewRelations = relations(blogPostView, ({ one }) => ({
  post: one(blogPost, { fields: [blogPostView.postId], references: [blogPost.id] }),
}));
