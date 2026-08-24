import { user } from '$lib/server/db/auth.schema'
import type { DrizzleDb } from '$lib/server/services/types'
import { and, eq, isNull } from 'drizzle-orm'

function slugifyName(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'author'
  )
}

/**
 * Ensure the user has a public author-page handle (`/blog/author/[slug]`).
 * Called when one of their posts is published; existing handles are never
 * changed, and collisions get a numeric suffix.
 *
 * The write is guarded with `profileSlug IS NULL` and retried on unique-
 * constraint hits, so concurrent publishes of same-named authors can't
 * clobber each other or fail the request.
 */
export async function ensureProfileSlug(db: DrizzleDb, userId: string): Promise<void> {
  const author = await db
    .select({
      displayName: user.displayName,
      name: user.name,
      profileSlug: user.profileSlug,
    })
    .from(user)
    .where(eq(user.id, userId))
    .get()

  if (!author || author.profileSlug) return

  const base = slugifyName(author.displayName ?? author.name)

  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = attempt === 0 ? base : `${base}-${attempt}`

    const clash = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.profileSlug, candidate))
      .get()
    if (clash) continue

    try {
      await db
        .update(user)
        .set({ profileSlug: candidate })
        .where(and(eq(user.id, userId), isNull(user.profileSlug)))
      return
    } catch (error) {
      // Lost a race or the candidate was taken between probe and write —
      // try the next suffix unless we're out of attempts
      if (String(error).includes('UNIQUE constraint') && attempt < 49) continue
      throw error
    }
  }
}
