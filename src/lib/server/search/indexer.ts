import { blogPost, comment, item, searchContent, user } from "#lib/server/db/tables/index.ts";
import { createSqliteSearchAdapter } from "#lib/server/search/adapter-sqlite.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { eq, isNull } from "drizzle-orm";

import type { SearchDocument } from "./types.ts";

function getAdapter(db: Db) {
  return createSqliteSearchAdapter(db);
}

function clearIndex(db: Db, entityType: string): void {
  db.delete(searchContent).where(eq(searchContent.entityType, entityType)).run();
}

export async function indexBlogPost(db: Db, postId: string): Promise<void> {
  const rows = await db
    .select({
      contentBody: blogPost.contentBody,
      excerpt: blogPost.excerpt,
      id: blogPost.id,
      slug: blogPost.slug,
      status: blogPost.status,
      title: blogPost.title,
      deletedAt: blogPost.deletedAt,
    })
    .from(blogPost)
    .where(eq(blogPost.id, postId))
    .limit(1);

  const post = rows[0];
  if (!post || post.deletedAt || post.status !== "published") {
    await deindexEntity(db, postId, "blog_post");
    return;
  }

  const document: SearchDocument = {
    content: [post.excerpt ?? "", post.contentBody ?? ""].join("\n").slice(0, 5000),
    entityId: post.id,
    entityType: "blog_post",
    metadata: { slug: post.slug, status: post.status },
    title: post.title ?? post.slug,
  };

  await getAdapter(db).index(document);
}

export async function indexItem(db: Db, itemId: string): Promise<void> {
  const rows = await db
    .select({
      description: item.description,
      id: item.id,
      name: item.name,
      status: item.status,
      deletedAt: item.deletedAt,
    })
    .from(item)
    .where(eq(item.id, itemId))
    .limit(1);

  const row = rows[0];
  if (!row || row.deletedAt || row.status === "archived") {
    await deindexEntity(db, itemId, "item");
    return;
  }

  const document: SearchDocument = {
    content: row.description ?? "",
    entityId: row.id,
    entityType: "item",
    metadata: { status: row.status },
    title: row.name,
  };

  await getAdapter(db).index(document);
}

export async function deindexEntity(db: Db, entityId: string, entityType: string): Promise<void> {
  await getAdapter(db).delete(entityId, entityType);
}

export async function reindexAllBlogPosts(db: Db): Promise<number> {
  const posts = await db
    .select({
      contentBody: blogPost.contentBody,
      excerpt: blogPost.excerpt,
      id: blogPost.id,
      slug: blogPost.slug,
      status: blogPost.status,
      title: blogPost.title,
    })
    .from(blogPost)
    .where(isNull(blogPost.deletedAt));
  clearIndex(db, "blog_post");

  let indexedCount = 0;
  for (const post of posts) {
    if (post.status === "published") {
      const document: SearchDocument = {
        content: [post.excerpt ?? "", post.contentBody ?? ""].join("\n").slice(0, 5000),
        entityId: post.id,
        entityType: "blog_post",
        metadata: { slug: post.slug, status: post.status },
        title: post.title ?? post.slug,
      };
      await getAdapter(db).index(document);
      indexedCount++;
    }
  }
  return indexedCount;
}

export async function reindexAllItems(db: Db): Promise<number> {
  const items = await db
    .select({
      description: item.description,
      id: item.id,
      name: item.name,
      status: item.status,
    })
    .from(item)
    .where(isNull(item.deletedAt));
  clearIndex(db, "item");

  let count = 0;
  for (const row of items) {
    if (row.status !== "archived") {
      const document: SearchDocument = {
        content: row.description ?? "",
        entityId: row.id,
        entityType: "item",
        metadata: { status: row.status },
        title: row.name,
      };
      await getAdapter(db).index(document);
      count++;
    }
  }
  return count;
}

export async function indexUser(db: Db, userId: string): Promise<void> {
  const rows = await db
    .select({
      bio: user.bio,
      displayName: user.displayName,
      email: user.email,
      id: user.id,
      name: user.name,
    })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  const row = rows[0];
  if (!row) return;

  const document: SearchDocument = {
    content: [row.displayName ?? "", row.name ?? "", row.bio ?? ""].join("\n"),
    entityId: row.id,
    entityType: "user",
    metadata: {},
    title: row.displayName ?? row.name ?? "User",
  };

  await getAdapter(db).index(document);
}

export async function reindexAllUsers(db: Db): Promise<number> {
  const users = await db
    .select({
      bio: user.bio,
      displayName: user.displayName,
      email: user.email,
      id: user.id,
      name: user.name,
    })
    .from(user);
  clearIndex(db, "user");

  let count = 0;
  for (const row of users) {
    const document: SearchDocument = {
      content: [row.displayName ?? "", row.name ?? "", row.email, row.bio ?? ""].join("\n"),
      entityId: row.id,
      entityType: "user",
      metadata: { email: row.email },
      title: row.displayName ?? row.name ?? row.email,
    };
    await getAdapter(db).index(document);
    count++;
  }
  return count;
}

export async function indexComment(db: Db, commentId: string): Promise<void> {
  const rows = await db
    .select({
      authorId: comment.authorId,
      content: comment.content,
      id: comment.id,
      postId: comment.postId,
      status: comment.status,
    })
    .from(comment)
    .where(eq(comment.id, commentId))
    .limit(1);

  const row = rows[0];
  if (!row || row.status !== "approved") {
    await deindexEntity(db, commentId, "comment");
    return;
  }

  const document: SearchDocument = {
    content: row.content.slice(0, 3000),
    entityId: row.id,
    entityType: "comment",
    metadata: { authorId: row.authorId, postId: row.postId, status: row.status },
    title: row.content.slice(0, 100),
  };

  await getAdapter(db).index(document);
}

export async function reindexAllComments(db: Db): Promise<number> {
  const comments = await db
    .select({
      authorId: comment.authorId,
      content: comment.content,
      id: comment.id,
      postId: comment.postId,
      status: comment.status,
    })
    .from(comment)
    .where(eq(comment.status, "approved"));
  clearIndex(db, "comment");

  let count = 0;
  for (const row of comments) {
    const document: SearchDocument = {
      content: row.content.slice(0, 3000),
      entityId: row.id,
      entityType: "comment",
      metadata: { authorId: row.authorId, postId: row.postId, status: row.status },
      title: row.content.slice(0, 100),
    };
    await getAdapter(db).index(document);
    count++;
  }
  return count;
}
