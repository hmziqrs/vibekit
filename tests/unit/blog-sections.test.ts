import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { createSectionSchema, updatePostSchema } from '$lib/validators/blog'
import { describe, expect, it } from 'vitest'

describe('blog sections (news/magazine categories)', () => {
  it('schema defines blog_section with unique slug and sort order', async () => {
    const schemaSource = readFileSync(resolve(process.cwd(), 'src/lib/server/db/schema.ts'), 'utf8')
    expect(schemaSource).toContain('blogSection = sqliteTable(')
    expect(schemaSource).toContain("'blog_section'")
    expect(schemaSource).toContain("'sort_order'")
    expect(schemaSource).toContain("sectionId: text('section_id')")
  })

  it('migration file exists for sections and author slugs', async () => {
    const migrationSource = readFileSync(
      resolve(process.cwd(), 'drizzle/0046_sections_author_slug.sql'),
      'utf8'
    )
    expect(migrationSource).toContain('CREATE TABLE IF NOT EXISTS `blog_section`')
    expect(migrationSource).toContain('ADD COLUMN `section_id`')
    expect(migrationSource).toContain('ADD COLUMN `profile_slug`')
    expect(migrationSource).toContain('user_profile_slug_unique')
  })

  it('hono API exposes section CRUD', async () => {
    const honoSource = readFileSync(resolve(process.cwd(), 'src/lib/server/hono/index.ts'), 'utf8')
    expect(honoSource).toContain('validate(createSectionSchema)')
    expect(honoSource).toContain('validate(updateSectionSchema)')
    expect(honoSource).toContain("'/sections'")
    expect(honoSource).toContain("'/sections/:id'")
  })

  it('public section browse route exists', async () => {
    expect(
      readFileSync(
        resolve(process.cwd(), 'src/routes/(blog)/blog/section/[slug]/+page.server.ts'),
        'utf8'
      )
    ).toContain('eq(blogPost.sectionId, section.id)')
  })

  it('author profile page route exists and falls back to user id', async () => {
    const authorPage = readFileSync(
      resolve(process.cwd(), 'src/routes/(blog)/blog/author/[slug]/+page.server.ts'),
      'utf8'
    )
    expect(authorPage).toContain('eq(user.profileSlug, slug)')
    expect(authorPage).toContain('eq(user.id, slug)')
  })

  it('createSectionSchema validates name and slug', () => {
    const ok = createSectionSchema.safeParse({ name: 'Politics', slug: 'politics' })
    expect(ok.success).toBe(true)

    const badSlug = createSectionSchema.safeParse({ name: 'Politics', slug: 'Not A Slug!' })
    expect(badSlug.success).toBe(false)

    const missingName = createSectionSchema.safeParse({ slug: 'politics' })
    expect(missingName.success).toBe(false)
  })

  it('post update schema accepts a nullable sectionId', () => {
    expect(updatePostSchema.safeParse({ sectionId: 'abc' }).success).toBe(true)
    expect(updatePostSchema.safeParse({ sectionId: null }).success).toBe(true)
    expect(updatePostSchema.safeParse({ sectionId: '' }).success).toBe(false)
  })
})
