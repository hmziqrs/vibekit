import { uuid } from "#lib/server/uuid.ts";
import { relations, sql } from "drizzle-orm";
import { type AnySQLiteColumn, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth.ts";
import { blogPost } from "./blog.ts";

export const uploadSession = sqliteTable(
  "upload_session",
  {
    chunkSize: integer("chunk_size").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    fileName: text("file_name").notNull(),
    fileSize: integer("file_size").notNull(),
    fileType: text("file_type").notNull(),
    id: text("id")
      .primaryKey()
      .notNull()
      .$defaultFn(() => uuid()),
    receivedChunks: text("received_chunks", { mode: "json" }).$type<number[]>().default([]),
    status: text("status", { enum: ["pending", "uploading", "complete", "assembling", "failed", "expired"] })
      .default("pending")
      .notNull(),
    storageKey: text("storage_key"),
    totalChunks: integer("total_chunks").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("upload_session_user_idx").on(table.userId),
    index("upload_session_status_idx").on(table.status),
    index("upload_session_expires_idx").on(table.expiresAt),
  ],
);

export const comment = sqliteTable(
  "comment",
  {
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    content: text("content").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    editedAt: integer("edited_at", { mode: "timestamp_ms" }),
    htmlContent: text("html_content"),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    ipAddress: text("ip_address"),
    moderatedAt: integer("moderated_at", { mode: "timestamp_ms" }),
    moderatedBy: text("moderated_by").references(() => user.id, { onDelete: "set null" }),
    parentId: text("parent_id").references((): AnySQLiteColumn => comment.id, { onDelete: "cascade" }),
    postId: text("post_id")
      .notNull()
      .references(() => blogPost.id, { onDelete: "cascade" }),
    spamReason: text("spam_reason"),
    spamScore: integer("spam_score").default(0),
    status: text("status", {
      enum: ["approved", "pending", "rejected", "spam"],
    })
      .default("pending")
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
    userAgent: text("user_agent"),
  },
  (table) => [
    index("comment_post_status_idx").on(table.postId, table.status, table.createdAt),
    index("comment_parent_idx").on(table.parentId),
    index("comment_author_idx").on(table.authorId),
    index("comment_status_created_idx").on(table.status, table.createdAt),
  ],
);

export const commentRelations = relations(comment, ({ one }) => ({
  author: one(user, { fields: [comment.authorId], references: [user.id] }),
  moderator: one(user, {
    fields: [comment.moderatedBy],
    references: [user.id],
    relationName: "commentModerator",
  }),
  parent: one(comment, {
    fields: [comment.parentId],
    references: [comment.id],
    relationName: "commentReplies",
  }),
  post: one(blogPost, { fields: [comment.postId], references: [blogPost.id] }),
}));

export const contentReport = sqliteTable(
  "content_report",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    description: text("description"),
    entityId: text("entity_id").notNull(),
    entityType: text("entity_type", {
      enum: ["blogPost", "comment", "contactSubmission", "item", "organization", "team", "user"],
    }).notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    reason: text("reason", {
      enum: ["harassment", "inappropriate", "misinformation", "other", "spam"],
    }).notNull(),
    reporterId: text("reporter_id").references(() => user.id, { onDelete: "set null" }),
    resolutionNote: text("resolution_note"),
    resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
    resolvedBy: text("resolved_by").references(() => user.id, { onDelete: "set null" }),
    status: text("status", { enum: ["dismissed", "pending", "resolved", "reviewing"] })
      .default("pending")
      .notNull(),
  },
  (table) => [
    index("content_report_entity_idx").on(table.entityType, table.entityId),
    index("content_report_status_created_idx").on(table.status, table.createdAt),
  ],
);

export const contentReportRelations = relations(contentReport, ({ one }) => ({
  reporter: one(user, {
    fields: [contentReport.reporterId],
    references: [user.id],
    relationName: "contentReportReporter",
  }),
  resolver: one(user, {
    fields: [contentReport.resolvedBy],
    references: [user.id],
    relationName: "contentReportResolver",
  }),
}));
