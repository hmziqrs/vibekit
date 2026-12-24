import { uuid } from "#lib/server/uuid.ts";
import { relations, sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth.ts";

export const blogSection = sqliteTable(
  "blog_section",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    description: text("description"),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
  },
  (table) => [index("blog_section_sort_idx").on(table.sortOrder)],
);

export const blogPost = sqliteTable(
  "blog_post",
  {
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    canonicalUrl: text("canonical_url"),
    contentBody: text("content_body"),
    coverImageUrl: text("cover_image_url"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
    excerpt: text("excerpt"),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    ogImageUrl: text("og_image_url"),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
    scheduledAt: integer("scheduled_at", { mode: "timestamp_ms" }),
    sectionId: text("section_id").references(() => blogSection.id, { onDelete: "set null" }),
    seoDescription: text("seo_description"),
    seoTitle: text("seo_title"),
    slug: text("slug").notNull().unique(),
    status: text("status", { enum: ["draft", "published", "archived", "scheduled"] })
      .default("draft")
      .notNull(),
    title: text("title").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
    viewCount: integer("view_count").default(0).notNull(),
  },
  (table) => [
    index("blog_post_status_deleted_published_idx").on(table.status, table.deletedAt, table.publishedAt),
    index("blog_post_deleted_idx").on(table.deletedAt),
    index("blog_post_section_idx").on(table.sectionId),
  ],
);

export const blogTag = sqliteTable("blog_tag", {
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  id: text("id")
    .primaryKey()
    .$defaultFn(() => uuid()),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
});

export const blogPostTag = sqliteTable(
  "blog_post_tag",
  {
    postId: text("post_id")
      .notNull()
      .references(() => blogPost.id, { onDelete: "cascade" }),
    tagId: text("tag_id")
      .notNull()
      .references(() => blogTag.id, { onDelete: "cascade" }),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.postId, table.tagId] }),
    postIdIdx: index("blog_post_tag_post_id_idx").on(table.postId),
    tagIdIdx: index("blog_post_tag_tag_id_idx").on(table.tagId),
  }),
);

export const blogSeries = sqliteTable("blog_series", {
  coverImageUrl: text("cover_image_url"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  description: text("description"),
  id: text("id")
    .primaryKey()
    .$defaultFn(() => uuid()),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
});

export const blogPostSeries = sqliteTable(
  "blog_post_series",
  {
    postId: text("post_id")
      .notNull()
      .references(() => blogPost.id, { onDelete: "cascade" }),
    seriesId: text("series_id")
      .notNull()
      .references(() => blogSeries.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.postId, table.seriesId] }),
    postIdIdx: index("blog_post_series_post_id_idx").on(table.postId),
    seriesIdIdx: index("blog_post_series_series_id_idx").on(table.seriesId),
  }),
);

export const blogPostSlugHistory = sqliteTable(
  "blog_post_slug_history",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    oldSlug: text("old_slug").notNull(),
    postId: text("post_id")
      .notNull()
      .references(() => blogPost.id, { onDelete: "cascade" }),
  },
  (table) => [index("blog_slug_history_old_slug_idx").on(table.oldSlug)],
);

export const blogPostRevision = sqliteTable(
  "blog_post_revision",
  {
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    changeDescription: text("change_description"),
    contentBody: text("content_body"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    excerpt: text("excerpt"),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    postId: text("post_id")
      .notNull()
      .references(() => blogPost.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
  },
  (table) => [index("blog_revision_post_id_idx").on(table.postId)],
);

export const blogPostRelations = relations(blogPost, ({ many, one }) => ({
  author: one(user, { fields: [blogPost.authorId], references: [user.id] }),
  postSeries: many(blogPostSeries),
  postTags: many(blogPostTag),
  revisions: many(blogPostRevision),
  slugHistory: many(blogPostSlugHistory),
}));

export const blogTagRelations = relations(blogTag, ({ many }) => ({
  postTags: many(blogPostTag),
}));

export const blogPostTagRelations = relations(blogPostTag, ({ one }) => ({
  post: one(blogPost, { fields: [blogPostTag.postId], references: [blogPost.id] }),
  tag: one(blogTag, { fields: [blogPostTag.tagId], references: [blogTag.id] }),
}));

export const blogSeriesRelations = relations(blogSeries, ({ many }) => ({
  postSeries: many(blogPostSeries),
}));

export const blogPostSeriesRelations = relations(blogPostSeries, ({ one }) => ({
  post: one(blogPost, { fields: [blogPostSeries.postId], references: [blogPost.id] }),
  series: one(blogSeries, { fields: [blogPostSeries.seriesId], references: [blogSeries.id] }),
}));

export const blogPostRevisionRelations = relations(blogPostRevision, ({ one }) => ({
  author: one(user, { fields: [blogPostRevision.authorId], references: [user.id] }),
  post: one(blogPost, { fields: [blogPostRevision.postId], references: [blogPost.id] }),
}));

export const blogPostSlugHistoryRelations = relations(blogPostSlugHistory, ({ one }) => ({
  post: one(blogPost, { fields: [blogPostSlugHistory.postId], references: [blogPost.id] }),
}));
