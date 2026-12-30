import { bodyText } from "#lib/post-body.ts";
import { blogPost, comment, item, user } from "#lib/server/db/tables/index.ts";
import { createSqliteSearchAdapter } from "#lib/server/search/adapter-sqlite.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { and, eq, isNull, ne } from "drizzle-orm";

import type { SearchDocument } from "./types.ts";

const POST_COLUMNS = {
  contentBody: blogPost.contentBody,
  excerpt: blogPost.excerpt,
  id: blogPost.id,
  slug: blogPost.slug,
  status: blogPost.status,
  title: blogPost.title,
};
const USER_COLUMNS = { bio: user.bio, displayName: user.displayName, id: user.id, name: user.name };
const COMMENT_COLUMNS = {
  authorId: comment.authorId,
  content: comment.content,
  id: comment.id,
  postId: comment.postId,
  status: comment.status,
};

type PostRow = Pick<typeof blogPost.$inferSelect, keyof typeof POST_COLUMNS>;
type UserRow = Pick<typeof user.$inferSelect, keyof typeof USER_COLUMNS>;
type CommentRow = Pick<typeof comment.$inferSelect, keyof typeof COMMENT_COLUMNS>;

const livePost = and(isNull(blogPost.deletedAt), eq(blogPost.status, "published"));
const approvedComment = eq(comment.status, "approved");

const postDocument = (post: PostRow): SearchDocument => ({
  content: [post.excerpt ?? "", bodyText(post.contentBody)].join("\n").slice(0, 5000),
  entityId: post.id,
  entityType: "blog_post",
  metadata: { slug: post.slug, status: post.status },
  title: post.title ?? post.slug,
});

const userDocument = (row: UserRow): SearchDocument => ({
  content: [row.displayName ?? "", row.name, row.bio ?? ""].join("\n"),
  entityId: row.id,
  entityType: "user",
  metadata: {},
  title: row.displayName ?? row.name,
});

const commentDocument = (row: CommentRow): SearchDocument => ({
  content: row.content.slice(0, 3000),
  entityId: row.id,
  entityType: "comment",
  metadata: { authorId: row.authorId, postId: row.postId, status: row.status },
  title: row.content.slice(0, 100),
});

async function indexOrRemove(db: Db, id: string, entityType: string, document: SearchDocument | null): Promise<void> {
  if (document) await createSqliteSearchAdapter(db).index(document);
  else await deindexEntity(db, id, entityType);
}

async function replaceAll(db: Db, entityType: string, documents: SearchDocument[]): Promise<number> {
  await createSqliteSearchAdapter(db).replaceType(entityType, documents);
  return documents.length;
}

export async function deindexEntity(db: Db, entityId: string, entityType: string): Promise<void> {
  await createSqliteSearchAdapter(db).delete(entityId, entityType);
}

export function indexBlogPost(db: Db, postId: string): Promise<void> {
  const post = db
    .select(POST_COLUMNS)
    .from(blogPost)
    .where(and(eq(blogPost.id, postId), livePost))
    .get();
  return indexOrRemove(db, postId, "blog_post", post ? postDocument(post) : null);
}

export function reindexAllBlogPosts(db: Db): Promise<number> {
  return replaceAll(db, "blog_post", db.select(POST_COLUMNS).from(blogPost).where(livePost).all().map(postDocument));
}

export function reindexAllItems(db: Db): Promise<number> {
  const items = db
    .select({ description: item.description, id: item.id, name: item.name, status: item.status })
    .from(item)
    .where(and(isNull(item.deletedAt), ne(item.status, "archived")))
    .all();
  const documents = items.map((row) => ({
    content: row.description ?? "",
    entityId: row.id,
    entityType: "item",
    metadata: { status: row.status },
    title: row.name,
  }));
  return replaceAll(db, "item", documents);
}

export async function indexUser(db: Db, userId: string): Promise<void> {
  const row = db.select(USER_COLUMNS).from(user).where(eq(user.id, userId)).get();
  if (row) await createSqliteSearchAdapter(db).index(userDocument(row));
}

export function reindexAllUsers(db: Db): Promise<number> {
  return replaceAll(db, "user", db.select(USER_COLUMNS).from(user).all().map(userDocument));
}

export function indexComment(db: Db, commentId: string): Promise<void> {
  const row = db
    .select(COMMENT_COLUMNS)
    .from(comment)
    .where(and(eq(comment.id, commentId), approvedComment))
    .get();
  return indexOrRemove(db, commentId, "comment", row ? commentDocument(row) : null);
}

export function reindexAllComments(db: Db): Promise<number> {
  const rows = db.select(COMMENT_COLUMNS).from(comment).where(approvedComment).all();
  return replaceAll(db, "comment", rows.map(commentDocument));
}
