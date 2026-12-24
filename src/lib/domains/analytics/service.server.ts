import { and, desc, eq, gte, isNotNull, sql } from "drizzle-orm";

import { transact, type Db } from "#lib/server/db/client.server.ts";
import { dbCount } from "#lib/server/db/helpers.server.ts";
import { blogPost, blogPostView } from "#lib/server/db/tables/index.ts";
import { NotFoundError } from "#lib/server/errors.ts";
import { uuid } from "#lib/server/uuid.ts";

const DEDUP_WINDOW_MS = 3_600_000;
const DAY_MS = 86_400_000;
const TOP_LIMIT = 10;
const COMPLETED_PROGRESS = 80;
const COMPLETED_SECONDS = 30;

export interface ViewInput {
  postId: string;
  referrer?: string | undefined;
  userAgent: string;
  visitorHash: string;
}

export interface ReadingInput {
  postId: string;
  progress: number;
  readTime: number;
  visitorHash: string;
}

const viewsBy = (postId: string, visitorHash: string) =>
  and(eq(blogPostView.postId, postId), eq(blogPostView.visitorHash, visitorHash));

export function recordView(db: Db, input: ViewInput) {
  const { postId, referrer, userAgent, visitorHash } = input;
  return transact(db, (tx) => {
    const post = tx.select({ status: blogPost.status }).from(blogPost).where(eq(blogPost.id, postId)).get();
    if (post?.status !== "published") throw new NotFoundError("Post not found");
    const since = new Date(Date.now() - DEDUP_WINDOW_MS);
    const recent = tx
      .select({ id: blogPostView.id })
      .from(blogPostView)
      .where(and(viewsBy(postId, visitorHash), gte(blogPostView.createdAt, since)))
      .get();
    if (recent) return null;
    const id = uuid();
    tx.insert(blogPostView)
      .values({
        id,
        postId,
        referrer: referrer ?? null,
        referrerDomain: referrer && URL.canParse(referrer) ? new URL(referrer).hostname : null,
        userAgent: userAgent.slice(0, 200),
        visitorHash,
      })
      .run();
    tx.update(blogPost)
      .set({ viewCount: sql`${blogPost.viewCount} + 1` })
      .where(eq(blogPost.id, postId))
      .run();
    return id;
  });
}

export function recordReading(db: Db, { postId, progress, readTime, visitorHash }: ReadingInput): void {
  const view = db
    .select({
      id: blogPostView.id,
      isCompleted: blogPostView.isCompleted,
      readingProgress: blogPostView.readingProgress,
    })
    .from(blogPostView)
    .where(viewsBy(postId, visitorHash))
    .orderBy(desc(blogPostView.createdAt))
    .limit(1)
    .get();
  if (!view) throw new NotFoundError("No view found");
  db.update(blogPostView)
    .set({
      isCompleted: view.isCompleted || (progress >= COMPLETED_PROGRESS && readTime >= COMPLETED_SECONDS),
      readTime,
      readingProgress: Math.max(view.readingProgress, progress),
    })
    .where(eq(blogPostView.id, view.id))
    .run();
}

const uniqueVisitors = (db: Db, where: ReturnType<typeof and>) =>
  db
    .select({ count: sql<number>`count(distinct ${blogPostView.visitorHash})` })
    .from(blogPostView)
    .where(where)
    .get()?.count ?? 0;

const percentage = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

export async function analyticsOverview(db: Db, days: number) {
  const inRange = gte(blogPostView.createdAt, new Date(Date.now() - days * DAY_MS));
  const [totalViews, completedReads] = await Promise.all([
    dbCount(db, blogPostView, inRange),
    dbCount(db, blogPostView, and(inRange, eq(blogPostView.isCompleted, true))),
  ]);
  const topPosts = db
    .select({ slug: blogPost.slug, title: blogPost.title, views: sql<number>`count(${blogPostView.id})` })
    .from(blogPostView)
    .innerJoin(blogPost, eq(blogPostView.postId, blogPost.id))
    .where(inRange)
    .groupBy(blogPost.id, blogPost.slug, blogPost.title)
    .orderBy(sql`count(${blogPostView.id}) desc`)
    .limit(TOP_LIMIT)
    .all();
  const referrers = db
    .select({ count: sql<number>`count(*)`, domain: blogPostView.referrerDomain })
    .from(blogPostView)
    .where(and(inRange, isNotNull(blogPostView.referrerDomain)))
    .groupBy(blogPostView.referrerDomain)
    .orderBy(sql`count(*) desc`)
    .limit(TOP_LIMIT)
    .all();
  return {
    avgCompletion: percentage(completedReads, totalViews),
    referrers,
    topPosts,
    totalViews,
    uniqueVisitors: uniqueVisitors(db, inRange),
  };
}

export async function postAnalytics(db: Db, postId: string, days: number) {
  const inRange = and(
    eq(blogPostView.postId, postId),
    gte(blogPostView.createdAt, new Date(Date.now() - days * DAY_MS)),
  );
  const [totalViews, completedReads] = await Promise.all([
    dbCount(db, blogPostView, inRange),
    dbCount(db, blogPostView, and(inRange, eq(blogPostView.isCompleted, true))),
  ]);
  const average = db
    .select({ seconds: sql<number | null>`cast(avg(${blogPostView.readTime}) as integer)` })
    .from(blogPostView)
    .where(and(inRange, isNotNull(blogPostView.readTime)))
    .get();
  const day = sql<string>`date(${blogPostView.createdAt} / 1000, 'unixepoch')`;
  const dailyViews = db
    .select({ count: sql<number>`count(*)`, date: day })
    .from(blogPostView)
    .where(inRange)
    .groupBy(day)
    .orderBy(day)
    .all();
  return {
    avgReadTime: average?.seconds ?? 0,
    completionRate: percentage(completedReads, totalViews),
    dailyViews,
    totalViews,
    uniqueVisitors: uniqueVisitors(db, inRange),
  };
}
