import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import type {
  CommentStatus,
  CreateCommentInput,
  ModerateCommentInput,
  UpdateCommentInput,
} from "#lib/domains/comments/contract.ts";
import { renderAndSanitize } from "#lib/markdown.ts";
import { writeAuditLog } from "#lib/server/audit.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { dbCount, findByIdOrThrow } from "#lib/server/db/helpers.server.ts";
import { blogPost, comment, user } from "#lib/server/db/tables/index.ts";
import { createEmailService } from "#lib/server/email/index.ts";
import { BadRequestError, ForbiddenError, NotFoundError } from "#lib/server/errors.ts";
import { createLogger } from "#lib/server/logger.ts";
import type { NotificationContent } from "#lib/domains/notifications/contract.ts";
import { createNotification, isEmailEnabled } from "#lib/domains/notifications/service.server.ts";
import { deindexEntity, indexComment } from "#lib/server/search/indexer.ts";
import type { EmailClient } from "#lib/server/services/types.ts";
import { detectSpam } from "./spam-detector.server.ts";
import { uuid } from "#lib/server/uuid.ts";

const EXCERPT_LENGTH = 150;

const logger = createLogger("comments");

interface Actor {
  userId: string;
  role: "admin" | "user";
}

export interface Author extends Actor {
  ipAddress: string;
  userAgent: string | null;
}

interface Mailing {
  email: EmailClient;
  origin: string;
}

async function settle(label: string, task: () => Promise<unknown>): Promise<void> {
  try {
    await task();
  } catch (error) {
    logger.error(label, { error });
  }
}

const isPublished = and(eq(blogPost.status, "published"), isNull(blogPost.deletedAt));

const publicColumns = {
  authorDisplayName: user.displayName,
  authorId: comment.authorId,
  authorImage: user.image,
  authorName: user.name,
  content: comment.content,
  createdAt: comment.createdAt,
  editedAt: comment.editedAt,
  htmlContent: comment.htmlContent,
  id: comment.id,
};

function publishedPost(db: Db, postId: string) {
  return db
    .select({ authorId: blogPost.authorId, slug: blogPost.slug, title: blogPost.title })
    .from(blogPost)
    .where(and(eq(blogPost.id, postId), isPublished))
    .get();
}

export async function listPublicComments(db: Db, postId: string, page: { limit: number; offset: number }) {
  if (!publishedPost(db, postId)) return { comments: [], total: 0 };

  const approvedTopLevel = and(eq(comment.postId, postId), isNull(comment.parentId), eq(comment.status, "approved"));
  const topLevel = await db
    .select({
      ...publicColumns,
      replyCount: sql<number>`(select count(*) from comment c2 where c2.parent_id = comment.id and c2.status = 'approved')`,
    })
    .from(comment)
    .innerJoin(user, eq(comment.authorId, user.id))
    .where(approvedTopLevel)
    .orderBy(desc(comment.createdAt))
    .limit(page.limit)
    .offset(page.offset);

  const parentIds = topLevel.map((entry) => entry.id);
  const replies = parentIds.length
    ? await db
        .select({ ...publicColumns, parentId: comment.parentId })
        .from(comment)
        .innerJoin(user, eq(comment.authorId, user.id))
        .where(and(inArray(comment.parentId, parentIds), eq(comment.status, "approved")))
        .orderBy(asc(comment.createdAt))
    : [];

  const byParent = Map.groupBy(replies, (reply) => reply.parentId);
  return {
    comments: topLevel.map((entry) => ({ ...entry, replies: byParent.get(entry.id) ?? [] })),
    total: await dbCount(db, comment, approvedTopLevel),
  };
}

async function notifyPostAuthor(
  db: Db,
  mailing: Mailing,
  note: {
    commentId: string;
    content: string;
    commenterId: string;
    post: { authorId: string; slug: string; title: string };
  },
): Promise<void> {
  const { post } = note;
  void settle("Comment notification failed", () =>
    createNotification(db, {
      body: `New comment on "${post.title}"`,
      entityId: note.commentId,
      entityType: "comment",
      metadata: { kind: "comment_new", params: { post: post.title } } satisfies NotificationContent,
      title: "New comment on your post",
      type: "info",
      userId: post.authorId,
    }),
  );

  await settle("Comment email notification failed", async () => {
    const recipient = db.select({ email: user.email }).from(user).where(eq(user.id, post.authorId)).get();
    if (!recipient?.email || !(await isEmailEnabled(db, post.authorId, "comment"))) return;
    const commenter = db.select({ name: user.name }).from(user).where(eq(user.id, note.commenterId)).get();
    await createEmailService(mailing.email, mailing.origin).sendCommentNotification(recipient.email, {
      commentAuthorName: commenter?.name ?? "A reader",
      commentExcerpt:
        note.content.length > EXCERPT_LENGTH ? `${note.content.slice(0, EXCERPT_LENGTH)}...` : note.content,
      postTitle: post.title,
      postUrl: `${mailing.origin}/blog/${post.slug}`,
    });
  });
}

export async function createComment(
  db: Db,
  mailing: Mailing,
  author: Author,
  postId: string,
  input: CreateCommentInput,
) {
  const post = publishedPost(db, postId);
  if (!post) throw new NotFoundError("Post not found");

  if (input.parentId) {
    const parent = db
      .select({ parentId: comment.parentId })
      .from(comment)
      .where(and(eq(comment.id, input.parentId), eq(comment.postId, postId)))
      .get();
    if (!parent) throw new NotFoundError("Parent comment not found");
    if (parent.parentId) throw new BadRequestError("Cannot reply to a reply");
  }

  const spam = await detectSpam({ content: input.content, db, ipAddress: author.ipAddress, userId: author.userId });
  const isAdmin = author.role === "admin";
  const status: CommentStatus = isAdmin ? "approved" : spam.isSpam ? "spam" : "pending";

  const id = uuid();
  await db.insert(comment).values({
    authorId: author.userId,
    content: input.content,
    htmlContent: renderAndSanitize(input.content),
    id,
    ipAddress: author.ipAddress,
    moderatedAt: status === "pending" ? null : new Date(),
    moderatedBy: isAdmin ? author.userId : null,
    parentId: input.parentId ?? null,
    postId,
    spamReason: spam.isSpam ? JSON.stringify(spam.reasons) : null,
    spamScore: spam.score,
    status,
    userAgent: author.userAgent,
  });

  await writeAuditLog(db, {
    action: "comment.create",
    entityId: id,
    entityType: "comment",
    metadata: { postId, spamScore: spam.score, status },
    userId: author.userId,
  });

  if (post.authorId !== author.userId) {
    await notifyPostAuthor(db, mailing, {
      commentId: id,
      content: input.content,
      commenterId: author.userId,
      post,
    });
  }

  if (status === "approved") await settle("Search index failed (comment create)", () => indexComment(db, id));

  return { id, status };
}

export async function updateComment(db: Db, author: Author, id: string, input: UpdateCommentInput): Promise<void> {
  const existing = await findByIdOrThrow(db, comment, id);
  if (existing.authorId !== author.userId) throw new ForbiddenError("Not your comment");
  if (existing.content === input.content) return;

  const spam = await detectSpam({ content: input.content, db, ipAddress: author.ipAddress, userId: author.userId });
  const remoderated: CommentStatus = spam.isSpam
    ? "spam"
    : existing.status === "approved"
      ? "pending"
      : existing.status;
  const status = author.role === "admin" ? existing.status : remoderated;

  await db
    .update(comment)
    .set({
      content: input.content,
      editedAt: new Date(),
      htmlContent: renderAndSanitize(input.content),
      spamReason: spam.isSpam ? JSON.stringify(spam.reasons) : null,
      spamScore: spam.score,
      status,
      ...(status === existing.status
        ? {}
        : { moderatedAt: status === "pending" ? null : new Date(), moderatedBy: null }),
    })
    .where(eq(comment.id, id));

  await writeAuditLog(db, {
    action: "comment.update",
    entityId: id,
    entityType: "comment",
    metadata: { from: existing.status, spamScore: spam.score, to: status },
    userId: author.userId,
  });

  await settle("Search index failed (comment update)", () =>
    status === "approved" ? indexComment(db, id) : deindexEntity(db, id, "comment"),
  );
}

export async function deleteComment(db: Db, actor: Actor, id: string): Promise<void> {
  const existing = await findByIdOrThrow(db, comment, id);
  if (existing.authorId !== actor.userId && actor.role !== "admin") throw new ForbiddenError("Not your comment");

  await db.delete(comment).where(eq(comment.id, id));
  await settle("Search deindex failed (comment delete)", () => deindexEntity(db, id, "comment"));
  await writeAuditLog(db, {
    action: "comment.delete",
    entityId: id,
    entityType: "comment",
    metadata: { postId: existing.postId },
    userId: actor.userId,
  });
}

export async function listCommentsForModeration(
  db: Db,
  query: {
    status: CommentStatus | undefined;
    sortBy: string;
    sortDir: "asc" | "desc";
    limit: number;
    offset: number;
  },
) {
  const where = query.status ? eq(comment.status, query.status) : undefined;
  const column =
    query.sortBy === "authorName" ? user.name : query.sortBy === "status" ? comment.status : comment.createdAt;
  const comments = await db
    .select({
      authorEmail: user.email,
      authorName: user.name,
      content: comment.content,
      createdAt: comment.createdAt,
      id: comment.id,
      moderatedAt: comment.moderatedAt,
      postId: comment.postId,
      postTitle: blogPost.title,
      spamReason: comment.spamReason,
      spamScore: comment.spamScore,
      status: comment.status,
    })
    .from(comment)
    .innerJoin(user, eq(comment.authorId, user.id))
    .leftJoin(blogPost, eq(comment.postId, blogPost.id))
    .where(where)
    .orderBy((query.sortDir === "asc" ? asc : desc)(column))
    .limit(query.limit)
    .offset(query.offset);
  return { comments, total: await dbCount(db, comment, where) };
}

export async function commentStats(db: Db) {
  const count = (status: CommentStatus) => dbCount(db, comment, eq(comment.status, status));
  const [approved, pending, rejected, spam] = await Promise.all([
    count("approved"),
    count("pending"),
    count("rejected"),
    count("spam"),
  ]);
  return { approved, pending, rejected, spam };
}

export async function moderateComment(
  db: Db,
  moderatorId: string,
  id: string,
  { status }: ModerateCommentInput,
): Promise<void> {
  const existing = await findByIdOrThrow(db, comment, id);
  await db.update(comment).set({ moderatedAt: new Date(), moderatedBy: moderatorId, status }).where(eq(comment.id, id));

  await writeAuditLog(db, {
    action: "comment.moderate",
    entityId: id,
    entityType: "comment",
    metadata: { from: existing.status, to: status },
    userId: moderatorId,
  });

  if (status !== "approved") {
    await settle("Search deindex failed (comment reject)", () => deindexEntity(db, id, "comment"));
    return;
  }
  void settle("Approval notification failed", () =>
    createNotification(db, {
      body: "Your comment has been approved",
      entityId: id,
      entityType: "comment",
      metadata: { kind: "comment_approved" } satisfies NotificationContent,
      title: "Comment approved",
      type: "success",
      userId: existing.authorId,
    }),
  );
  await settle("Search index failed (comment approve)", () => indexComment(db, id));
}

export async function removeCommentAsAdmin(db: Db, adminId: string, id: string): Promise<void> {
  const existing = await findByIdOrThrow(db, comment, id);
  await db.delete(comment).where(eq(comment.id, id));
  await settle("Search deindex failed (admin comment delete)", () => deindexEntity(db, id, "comment"));
  await writeAuditLog(db, {
    action: "comment.admin_delete",
    entityId: id,
    entityType: "comment",
    metadata: { originalStatus: existing.status, postId: existing.postId },
    userId: adminId,
  });
}
