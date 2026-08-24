import { estimateReadingTime } from '$lib/reading-time'
import { dbCount, type getDb } from '$lib/server/db'
import { blogPost, blogSection } from '$lib/server/db/schema'
import { and, asc, desc, eq, isNull } from 'drizzle-orm'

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

  const section = await db
    .select({
      description: blogSection.description,
      id: blogSection.id,
      name: blogSection.name,
      slug: blogSection.slug,
    })
    .from(blogSection)
    .where(eq(blogSection.slug, slug))
    .get()

  const sections = await db
    .select({ name: blogSection.name, slug: blogSection.slug })
    .from(blogSection)
    .orderBy(asc(blogSection.sortOrder), asc(blogSection.name))

  if (!section) {
    return { page, posts: [], section: null, sections, total: 0 }
  }

  const whereClause = and(
    eq(blogPost.status, 'published'),
    isNull(blogPost.deletedAt),
    eq(blogPost.sectionId, section.id)
  )

  const [total, sectionPosts] = await Promise.all([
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

  // Strip contentBody from the payload; only the reading-time estimate ships to the client
  const posts = sectionPosts.map(({ contentBody, ...post }) => ({
    ...post,
    readingTime: estimateReadingTime(contentBody),
  }))

  return { page, posts, section, sections, total }
}
