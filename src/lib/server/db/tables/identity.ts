import { uuid } from "#lib/server/uuid.ts";
import { relations, sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { user } from "./auth.ts";

export const trustedDevice = sqliteTable(
  "trusted_device",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    ipAddress: text("ip_address"),
    tokenHash: text("token_hash").notNull(),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("trusted_device_user_idx").on(table.userId),
    index("trusted_device_expires_idx").on(table.expiresAt),
  ],
);

export const impersonationSession = sqliteTable(
  "impersonation_session",
  {
    adminUserId: text("admin_user_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    endedAt: integer("ended_at", { mode: "timestamp_ms" }),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    reason: text("reason"),
    sessionToken: text("session_token").notNull(),
    targetUserId: text("target_user_id").references(() => user.id, { onDelete: "set null" }),
  },
  (table) => [
    index("impersonation_admin_idx").on(table.adminUserId),
    index("impersonation_session_token_idx").on(table.sessionToken),
    uniqueIndex("impersonation_session_token_unique_idx").on(table.sessionToken),
  ],
);

export const loginAttempt = sqliteTable("login_attempt", {
  attemptCount: integer("attempt_count").notNull().default(0),
  id: text("id").primaryKey(),
  lastAttemptAt: integer("last_attempt_at", { mode: "timestamp_ms" }).notNull(),
  lockedUntil: integer("locked_until", { mode: "timestamp" }),
});

export const securityEvent = sqliteTable(
  "security_event",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    eventType: text("event_type").notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    ipAddress: text("ip_address"),
    metadata: text("metadata"),
    userAgent: text("user_agent"),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  },
  (table) => [
    index("security_event_type_created_idx").on(table.eventType, table.createdAt),
    index("security_event_user_id_idx").on(table.userId),
  ],
);

export const securityEventRelations = relations(securityEvent, ({ one }) => ({
  user: one(user, { fields: [securityEvent.userId], references: [user.id] }),
}));

export const impersonationSessionRelations = relations(impersonationSession, ({ one }) => ({
  adminUser: one(user, {
    fields: [impersonationSession.adminUserId],
    references: [user.id],
    relationName: "impersonationAdmin",
  }),
  targetUser: one(user, {
    fields: [impersonationSession.targetUserId],
    references: [user.id],
    relationName: "impersonationTarget",
  }),
}));

export const apiKey = sqliteTable(
  "api_key",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    keyHash: text("key_hash").notNull().unique(),
    keyPrefix: text("key_prefix").notNull(),
    lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
    name: text("name").notNull(),
    previousKeyExpiresAt: integer("previous_key_expires_at", { mode: "timestamp_ms" }),
    previousKeyHash: text("previous_key_hash"),
    rateLimit: integer("rate_limit"),
    requestCount: integer("request_count").default(0).notNull(),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
    scopes: text("scopes", { mode: "json" }).$type<string[]>().notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("api_key_user_idx").on(table.userId),
    index("api_key_hash_idx").on(table.keyHash),
    index("api_key_previous_hash_idx").on(table.previousKeyHash),
  ],
);

export const apiKeyRelations = relations(apiKey, ({ one }) => ({
  user: one(user, { fields: [apiKey.userId], references: [user.id] }),
}));

export const apiKeyUsageLog = sqliteTable(
  "api_key_usage_log",
  {
    apiKeyId: text("api_key_id").references(() => apiKey.id, { onDelete: "set null" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    endpoint: text("endpoint").notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    ipAddress: text("ip_address"),
    method: text("method").notNull(),
    statusCode: integer("status_code").notNull(),
    userAgent: text("user_agent"),
  },
  (table) => [
    index("api_key_usage_api_key_idx").on(table.apiKeyId),
    index("api_key_usage_created_idx").on(table.createdAt),
  ],
);

export const apiKeyUsageLogRelations = relations(apiKeyUsageLog, ({ one }) => ({
  apiKey: one(apiKey, { fields: [apiKeyUsageLog.apiKeyId], references: [apiKey.id] }),
}));

export const oauthState = sqliteTable(
  "oauth_state",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    data: text("data", { mode: "json" })
      .$type<{
        codeVerifier?: string;
        provider: string;
        redirectUrl?: string;
        userId: string;
      }>()
      .notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
  },
  (table) => [index("oauth_state_created_idx").on(table.createdAt)],
);
