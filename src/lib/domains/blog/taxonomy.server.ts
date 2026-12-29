import { and, eq, ne, or, sql } from "drizzle-orm";
import type { z } from "zod/v4";

import type {
  createSectionSchema,
  createSeriesSchema,
  updateSectionSchema,
  updateSeriesSchema,
} from "#lib/domains/blog/contract.ts";
import { recordAudit } from "#lib/server/audit.ts";
import { clearBlogCache } from "#lib/server/blog-cache.server.ts";
import { transact, type Db, type Transaction } from "#lib/server/db/client.server.ts";
import {
  blogPost,
  blogPostSeries,
  blogPostTag,
  blogSection,
  blogSeries,
  blogTag,
} from "#lib/server/db/tables/index.ts";
import { ConflictError, NotFoundError } from "#lib/server/errors.ts";
import { uuid } from "#lib/server/uuid.ts";

export function tagSlug(name: string): string {
  const slug = name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
  return slug || `tag-${uuid().slice(-12)}`;
}

export function listTags(db: Db) {
  const postCount = sql<number>`(select count(*) from ${blogPostTag} where ${blogPostTag.tagId} = ${blogTag}.id)`;
  return db
    .select({ id: blogTag.id, name: blogTag.name, postCount, slug: blogTag.slug })
    .from(blogTag)
    .orderBy(blogTag.name)
    .all();
}

function assertTagFree(tx: Transaction, name: string, slug: string, ownId: string): void {
  const taken = tx
    .select({ id: blogTag.id })
    .from(blogTag)
    .where(and(or(eq(blogTag.slug, slug), eq(blogTag.name, name)), ne(blogTag.id, ownId)))
    .get();
  if (taken) throw new ConflictError("Tag already exists");
}

export function createTag(db: Db, userId: string, name: string) {
  const id = uuid();
  const slug = tagSlug(name);
  transact(db, (tx) => {
    assertTagFree(tx, name, slug, id);
    tx.insert(blogTag).values({ id, name, slug }).run();
    recordAudit(tx, {
      action: "blog_tag.create",
      entityId: id,
      entityType: "blog_tag",
      metadata: { name, slug },
      userId,
    });
  });
  return { id };
}

export function updateTag(db: Db, userId: string, id: string, name: string): void {
  transact(db, (tx) => {
    const existing = tx.select({ name: blogTag.name }).from(blogTag).where(eq(blogTag.id, id)).get();
    if (!existing) throw new NotFoundError();
    const slug = tagSlug(name);
    assertTagFree(tx, name, slug, id);
    tx.update(blogTag).set({ name, slug }).where(eq(blogTag.id, id)).run();
    const metadata = { name, oldName: existing.name, slug };
    recordAudit(tx, { action: "blog_tag.update", entityId: id, entityType: "blog_tag", metadata, userId });
  });
  clearBlogCache();
}

export function deleteTag(db: Db, userId: string, id: string): void {
  transact(db, (tx) => {
    const removed = tx.delete(blogTag).where(eq(blogTag.id, id)).returning({ name: blogTag.name }).get();
    if (!removed) throw new NotFoundError();
    recordAudit(tx, { action: "blog_tag.delete", entityId: id, entityType: "blog_tag", metadata: removed, userId });
  });
  clearBlogCache();
}

export function listSeries(db: Db) {
  const postCount = sql<number>`(select count(*) from ${blogPostSeries} where ${blogPostSeries.seriesId} = ${blogSeries}.id)`;
  return db
    .select({
      coverImageUrl: blogSeries.coverImageUrl,
      description: blogSeries.description,
      id: blogSeries.id,
      name: blogSeries.name,
      postCount,
      slug: blogSeries.slug,
    })
    .from(blogSeries)
    .orderBy(blogSeries.name)
    .all();
}

function assertSeriesSlugFree(tx: Transaction, slug: string, ownId: string): void {
  const taken = tx
    .select({ id: blogSeries.id })
    .from(blogSeries)
    .where(and(eq(blogSeries.slug, slug), ne(blogSeries.id, ownId)))
    .get();
  if (taken) throw new ConflictError("Series slug already exists");
}

export function createSeries(db: Db, userId: string, input: z.infer<typeof createSeriesSchema>) {
  const id = uuid();
  transact(db, (tx) => {
    assertSeriesSlugFree(tx, input.slug, id);
    tx.insert(blogSeries)
      .values({ ...input, id })
      .run();
    const metadata = { name: input.name, slug: input.slug };
    recordAudit(tx, { action: "blog_series.create", entityId: id, entityType: "blog_series", metadata, userId });
  });
  return { id };
}

export function updateSeries(db: Db, userId: string, id: string, input: z.infer<typeof updateSeriesSchema>): void {
  transact(db, (tx) => {
    const existing = tx.select().from(blogSeries).where(eq(blogSeries.id, id)).get();
    if (!existing) throw new NotFoundError();
    if (input.slug !== undefined) assertSeriesSlugFree(tx, input.slug, id);
    tx.update(blogSeries)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(blogSeries.id, id))
      .run();
    const metadata = { name: existing.name, slug: existing.slug };
    recordAudit(tx, { action: "blog_series.update", entityId: id, entityType: "blog_series", metadata, userId });
  });
  clearBlogCache();
}

export function deleteSeries(db: Db, userId: string, id: string): void {
  transact(db, (tx) => {
    const removed = tx.delete(blogSeries).where(eq(blogSeries.id, id)).returning({ name: blogSeries.name }).get();
    if (!removed) throw new NotFoundError();
    recordAudit(tx, {
      action: "blog_series.delete",
      entityId: id,
      entityType: "blog_series",
      metadata: removed,
      userId,
    });
  });
  clearBlogCache();
}

export function listSections(db: Db) {
  const postCount = sql<number>`(select count(*) from ${blogPost} where ${blogPost.sectionId} = ${blogSection}.id)`;
  return db
    .select({
      description: blogSection.description,
      id: blogSection.id,
      name: blogSection.name,
      postCount,
      slug: blogSection.slug,
      sortOrder: blogSection.sortOrder,
    })
    .from(blogSection)
    .orderBy(blogSection.sortOrder, blogSection.name)
    .all();
}

function assertSectionSlugFree(tx: Transaction, slug: string, ownId: string): void {
  const taken = tx
    .select({ id: blogSection.id })
    .from(blogSection)
    .where(and(eq(blogSection.slug, slug), ne(blogSection.id, ownId)))
    .get();
  if (taken) throw new ConflictError("Section slug already exists");
}

export function createSection(db: Db, userId: string, input: z.infer<typeof createSectionSchema>) {
  const id = uuid();
  transact(db, (tx) => {
    assertSectionSlugFree(tx, input.slug, id);
    tx.insert(blogSection)
      .values({ ...input, id, sortOrder: input.sortOrder ?? 0 })
      .run();
    const metadata = { name: input.name, slug: input.slug };
    recordAudit(tx, { action: "blog_section.create", entityId: id, entityType: "blog_section", metadata, userId });
  });
  return { id };
}

export function updateSection(db: Db, userId: string, id: string, input: z.infer<typeof updateSectionSchema>): void {
  transact(db, (tx) => {
    const existing = tx.select().from(blogSection).where(eq(blogSection.id, id)).get();
    if (!existing) throw new NotFoundError();
    if (input.slug !== undefined) assertSectionSlugFree(tx, input.slug, id);
    tx.update(blogSection)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(blogSection.id, id))
      .run();
    const metadata = { name: existing.name, slug: existing.slug };
    recordAudit(tx, { action: "blog_section.update", entityId: id, entityType: "blog_section", metadata, userId });
  });
  clearBlogCache();
}

export function deleteSection(db: Db, userId: string, id: string): void {
  transact(db, (tx) => {
    const removed = tx.delete(blogSection).where(eq(blogSection.id, id)).returning({ name: blogSection.name }).get();
    if (!removed) throw new NotFoundError();
    recordAudit(tx, {
      action: "blog_section.delete",
      entityId: id,
      entityType: "blog_section",
      metadata: removed,
      userId,
    });
  });
  clearBlogCache();
}
