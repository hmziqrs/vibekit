import { and, asc, desc, eq, isNotNull, isNull, ne, or, type SQL } from "drizzle-orm";
import type { z } from "zod/v4";

import type { CreatePost, PostVersions, updatePostSchema } from "#lib/domains/blog/contract.ts";
import { isEditorDocument } from "#lib/post-body.ts";
import { sanitizeHtml } from "#lib/sanitize-html.ts";
import { recordAudit } from "#lib/server/audit.ts";
import { clearBlogCache } from "#lib/server/blog-cache.server.ts";
import { ensureProfileSlug } from "#lib/domains/users/service.server.ts";
import { transact, type Db, type Transaction } from "#lib/server/db/client.server.ts";
import { dbCount } from "#lib/server/db/helpers.server.ts";
import {
  blogPost,
  blogPostRevision,
  blogPostSeries,
  blogPostSlugHistory,
  blogPostTag,
} from "#lib/server/db/tables/index.ts";
import { BadRequestError, ConflictError, NotFoundError } from "#lib/server/errors.ts";
import { likeContains } from "#lib/server/escape-like.ts";
import { uuid } from "#lib/server/uuid.ts";

import { reindexPosts } from "./reindex.server.ts";

type UpdatePost = z.infer<typeof updatePostSchema>;
type Post = typeof blogPost.$inferSelect;

const PAGE_SIZE = 20;
const SORTABLE = {
  createdAt: blogPost.createdAt,
  publishedAt: blogPost.publishedAt,
  slug: blogPost.slug,
  status: blogPost.status,
  title: blogPost.title,
};
const STATUSES = ["draft", "published", "archived", "scheduled"] as const;

function listFilter(status: string, q: string | undefined): SQL | undefined {
  if (status === "trash") return and(isNotNull(blogPost.deletedAt), searchFilter(q));
  const known = STATUSES.find((value) => value === status);
  return and(known ? eq(blogPost.status, known) : undefined, isNull(blogPost.deletedAt), searchFilter(q));
}

function searchFilter(q: string | undefined): SQL | undefined {
  if (!q || q.length < 2) return undefined;
  const columns = [blogPost.title, blogPost.slug, blogPost.excerpt, blogPost.contentBody];
  return or(...columns.map((column) => likeContains(column, q)));
}

export async function listPosts(db: Db, query: { page: number; q?: string; sort: string; status: string }) {
  const [field = "createdAt", direction] = query.sort.split(":");
  const column = Object.hasOwn(SORTABLE, field) ? SORTABLE[field as keyof typeof SORTABLE] : null;
  const order = direction === "asc" ? asc : desc;
  const where = listFilter(query.status, query.q);
  const posts = db
    .select({
      coverImageUrl: blogPost.coverImageUrl,
      createdAt: blogPost.createdAt,
      deletedAt: blogPost.deletedAt,
      excerpt: blogPost.excerpt,
      id: blogPost.id,
      publishedAt: blogPost.publishedAt,
      scheduledAt: blogPost.scheduledAt,
      slug: blogPost.slug,
      status: blogPost.status,
      title: blogPost.title,
      updatedAt: blogPost.updatedAt,
    })
    .from(blogPost)
    .where(where)
    .orderBy(column ? order(column) : desc(blogPost.createdAt))
    .limit(PAGE_SIZE)
    .offset((query.page - 1) * PAGE_SIZE)
    .all();
  return { limit: PAGE_SIZE, page: query.page, posts, total: await dbCount(db, blogPost, where) };
}

export function livePost(db: Db | Transaction, id: string): Post {
  const post = db
    .select()
    .from(blogPost)
    .where(and(eq(blogPost.id, id), isNull(blogPost.deletedAt)))
    .get();
  if (!post) throw new NotFoundError();
  return post;
}

export function postContent(db: Db, idOrSlug: string) {
  const post = db
    .select({ contentBody: blogPost.contentBody, id: blogPost.id, title: blogPost.title })
    .from(blogPost)
    .where(and(isNull(blogPost.deletedAt), or(eq(blogPost.id, idOrSlug), eq(blogPost.slug, idOrSlug))))
    .get();
  if (!post) throw new NotFoundError();
  return post;
}

function assertSlugFree(tx: Transaction, slug: string, ownId: string): void {
  const taken = tx
    .select({ id: blogPost.id })
    .from(blogPost)
    .where(and(eq(blogPost.slug, slug), ne(blogPost.id, ownId)))
    .get();
  if (taken) throw new ConflictError("Slug already exists");
}

function setTags(tx: Transaction, postId: string, tagIds: string[]): void {
  tx.delete(blogPostTag).where(eq(blogPostTag.postId, postId)).run();
  if (tagIds.length === 0) return;
  tx.insert(blogPostTag)
    .values([...new Set(tagIds)].map((tagId) => ({ postId, tagId })))
    .run();
}

function setSeries(tx: Transaction, postId: string, series: { id: string; sortOrder: number }[]): void {
  tx.delete(blogPostSeries).where(eq(blogPostSeries.postId, postId)).run();
  if (series.length === 0) return;
  tx.insert(blogPostSeries)
    .values(series.map((entry) => ({ postId, seriesId: entry.id, sortOrder: entry.sortOrder })))
    .run();
}

function writeChecked<T>(db: Db, body: (tx: Transaction) => T extends PromiseLike<unknown> ? never : T): T {
  try {
    return transact<T>(db, body);
  } catch (error) {
    if (String(error).includes("FOREIGN KEY constraint")) {
      throw new BadRequestError("Unknown tag, series or section");
    }
    throw error;
  }
}

function storedBody<T extends string | null | undefined>(body: T): T | string {
  return body && !isEditorDocument(body) ? sanitizeHtml(body) : body;
}

export async function createPost(db: Db, authorId: string, input: CreatePost) {
  const { tagIds, seriesIds, scheduledAt, contentBody, status, ...fields } = input;
  const id = uuid();
  if (status === "published") await ensureProfileSlug(db, authorId);
  writeChecked(db, (tx) => {
    assertSlugFree(tx, fields.slug, id);
    tx.insert(blogPost)
      .values({
        ...fields,
        authorId,
        contentBody: storedBody(contentBody) ?? null,
        id,
        publishedAt: status === "published" ? new Date() : null,
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        status,
      })
      .run();
    setTags(tx, id, tagIds ?? []);
    setSeries(tx, id, seriesIds ?? []);
    const metadata = { slug: fields.slug, status, title: fields.title };
    recordAudit(tx, { action: "blog.create", entityId: id, entityType: "blog_post", metadata, userId: authorId });
  });
  if (status === "published") clearBlogCache();
  await reindexPosts(db, [id]);
  return { id };
}

function assertScheduleHasDate(existing: Post, input: UpdatePost): void {
  const status = input.status ?? existing.status;
  const scheduledAt = input.scheduledAt === undefined ? existing.scheduledAt : input.scheduledAt;
  if (status !== "scheduled" || scheduledAt) return;
  throw new BadRequestError("A scheduled post needs a date");
}

function changesOf(existing: Post, input: UpdatePost): Partial<typeof blogPost.$inferInsert> {
  const { tagIds: _tags, seriesIds: _series, baseUpdatedAt: _base, contentBody, ...fields } = input;
  const changes: Partial<typeof blogPost.$inferInsert> = Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  );
  if (contentBody !== undefined) changes.contentBody = storedBody(contentBody);
  if (input.status === "published" && !existing.publishedAt) changes.publishedAt = new Date();
  return { ...changes, updatedAt: new Date() };
}

function addRevision(tx: Transaction, authorId: string, post: Post, description: string): void {
  tx.insert(blogPostRevision)
    .values({
      authorId,
      changeDescription: description,
      contentBody: post.contentBody,
      excerpt: post.excerpt,
      id: uuid(),
      postId: post.id,
      title: post.title,
    })
    .run();
}

function assertUnchangedSince(post: Post, baseUpdatedAt: string | undefined): void {
  if (baseUpdatedAt !== undefined && Date.parse(baseUpdatedAt) !== post.updatedAt.getTime()) {
    throw new ConflictError("This post changed since you opened it");
  }
}

export async function updatePost(db: Db, userId: string, id: string, input: UpdatePost): Promise<PostVersions> {
  const found = livePost(db, id);
  if (input.status === "published" && !found.publishedAt) await ensureProfileSlug(db, found.authorId);
  const { before, after } = writeChecked(db, (tx) => {
    const existing = livePost(tx, id);
    assertUnchangedSince(existing, input.baseUpdatedAt);
    assertScheduleHasDate(existing, input);
    const changes = changesOf(existing, input);
    if (changes.slug !== undefined && changes.slug !== existing.slug) {
      assertSlugFree(tx, changes.slug, id);
      tx.insert(blogPostSlugHistory).values({ id: uuid(), oldSlug: existing.slug, postId: id }).run();
    }
    tx.update(blogPost).set(changes).where(eq(blogPost.id, id)).run();
    const next = livePost(tx, id);
    if (input.contentBody !== undefined || input.title !== undefined) {
      addRevision(tx, userId, next, input.status === "published" ? "Published" : "Draft save");
    }
    if (input.tagIds !== undefined) setTags(tx, id, input.tagIds);
    if (input.seriesIds !== undefined) setSeries(tx, id, input.seriesIds);
    const metadata = { slug: next.slug, title: existing.title };
    recordAudit(tx, { action: "blog.update", entityId: id, entityType: "blog_post", metadata, userId });
    return { before: existing, after: next };
  });
  if (before.status === "published" || after.status === "published") clearBlogCache();
  await reindexPosts(db, [id]);
  return { previousUpdatedAt: before.updatedAt.toISOString(), updatedAt: after.updatedAt.toISOString() };
}
