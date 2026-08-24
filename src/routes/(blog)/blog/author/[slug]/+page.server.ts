import { estimateReadingTime } from '$lib/reading-time'
import { dbCount, type getDb } from '$lib/server/db'
import { user } from '$lib/server/db/auth.schema'
import { blogPost } from '$lib/server/db/schema'
import { and, desc, eq, isNull, or } from 'drizzle-orm'

import type { PageServerLoad } from './$types'

// Narrow AppDb union to a single type so .select() overload resolution works.
type Db = ReturnType<typeof getDb>

export const load: PageServerLoad = async ({ locals, params, setHeaders, url }) => {
  setHeaders({
    'CDN-Cache-Control': 'public, max-age=3600',
    'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=60',
  })

  const db = locals.services.db as Db
  const { slug } = params
  const page = Math.max(1, Number(url.searchParams.get('page') || '1'))
  const limit = 10
  const offset = (page - 1) * limit

  // Handle may be the stored profile slug, or the user id for authors
  // published before slugs were introduced. Only active users are exposed.
  const author = await db
    .select({
      bio: user.bio,
      id: user.id,
      image: user.image,
      name: user.displayName,
      profileSlug: user.profileSlug,
      userName: user.name,
    })
    .from(user)
    .where(and(eq(user.status, 'active'), or(eq(user.profileSlug, slug), eq(user.id, slug))))
    .get()

  if (!author) {
    return { author: null, page, posts: [], total: 0 }
  }

  const whereClause = and(
    eq(blogPost.status, 'published'),
    isNull(blogPost.deletedAt),
    eq(blogPost.authorId, author.id)
  )

  const [total, authorPosts] = await Promise.all([
    dbCount(db, blogPost, whereClause),
    db
      .select({
        contentBody: blogPost.contentBody,
        coverImageUrl: blogPost.coverImageUrl,
        createdAt: blogPost.createdAt,
        excerpt: blogPost.excerpt,
        id: blogPost.id,
        publishedAt: blogPost.publishedAt,
        slug: blogPost.slug,
        title: blogPost.title,
      })
      .from(blogPost)
      .where(whereClause)
      .orderBy(desc(blogPost.publishedAt))
      .limit(limit)
      .offset(offset),
  ])

  // The raw-id branch is a fallback for legacy authors; never expose a
  // member with zero published posts through it
  if (slug === author.id && !author.profileSlug && total === 0) {
    return { author: null, page, posts: [], total: 0 }
  }

  // Strip contentBody from the payload; only the reading-time estimate ships to the client
  const posts = authorPosts.map(({ contentBody, ...post }) => ({
    ...post,
    readingTime: estimateReadingTime(contentBody),
  }))

  return {
    author: {
      ...author,
      handle: author.profileSlug ?? author.id,
      name: author.name ?? author.userName,
    },
    page,
    posts,
    total,
  }
}
