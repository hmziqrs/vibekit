import type { OgEntryLike } from "@hmziqrs/brand-core/og";
import { and, eq, isNull, or } from "drizzle-orm";

import { blog_author_meta_description } from "#lib/paraglide/messages/blog_author_meta_description.js";
import { blog_author_meta_title } from "#lib/paraglide/messages/blog_author_meta_title.js";
import { blog_section_meta_description } from "#lib/paraglide/messages/blog_section_meta_description.js";
import { blog_series_meta_description } from "#lib/paraglide/messages/blog_series_meta_description.js";
import { blog_series_meta_title } from "#lib/paraglide/messages/blog_series_meta_title.js";
import { blog_tag_meta_description } from "#lib/paraglide/messages/blog_tag_meta_description.js";
import { blog_tag_meta_title } from "#lib/paraglide/messages/blog_tag_meta_title.js";
import { baseLocale, localizeHref, type Locale } from "#lib/paraglide/runtime.js";
import type { Db } from "#lib/server/db/client.server.ts";
import { blogPost, blogSection, blogSeries, blogTag, user } from "#lib/server/db/tables/index.ts";

type Card = Pick<OgEntryLike, "title" | "description" | "date">;
type Options = { locale: Locale };

const published = and(eq(blogPost.status, "published"), isNull(blogPost.deletedAt));

function postCard(db: Db, slug: string): Card | null {
  const post = db
    .select({
      excerpt: blogPost.excerpt,
      publishedAt: blogPost.publishedAt,
      seoDescription: blogPost.seoDescription,
      title: blogPost.title,
    })
    .from(blogPost)
    .where(and(eq(blogPost.slug, slug), published))
    .get();
  if (!post) return null;
  return {
    title: post.title,
    description: post.seoDescription ?? post.excerpt ?? undefined,
    date: post.publishedAt ?? undefined,
  };
}

function tagCard(db: Db, slug: string, options: Options): Card | null {
  const tag = db.select({ name: blogTag.name }).from(blogTag).where(eq(blogTag.slug, slug)).get();
  if (!tag) return null;
  return { title: blog_tag_meta_title(tag, options), description: blog_tag_meta_description(tag, options) };
}

function sectionCard(db: Db, slug: string, options: Options): Card | null {
  const section = db.select({ name: blogSection.name }).from(blogSection).where(eq(blogSection.slug, slug)).get();
  if (!section) return null;
  return { title: section.name, description: blog_section_meta_description(section, options) };
}

function seriesCard(db: Db, slug: string, options: Options): Card | null {
  const series = db.select({ name: blogSeries.name }).from(blogSeries).where(eq(blogSeries.slug, slug)).get();
  if (!series) return null;
  return { title: blog_series_meta_title(series, options), description: blog_series_meta_description(series, options) };
}

function authorCard(db: Db, handle: string, options: Options): Card | null {
  const author = db
    .select({ displayName: user.displayName, id: user.id, profileSlug: user.profileSlug, userName: user.name })
    .from(user)
    .where(and(eq(user.status, "active"), or(eq(user.profileSlug, handle), eq(user.id, handle))))
    .get();
  if (!author) return null;
  const listed = () =>
    db
      .select({ id: blogPost.id })
      .from(blogPost)
      .where(and(eq(blogPost.authorId, author.id), published))
      .get();
  if (handle === author.id && !author.profileSlug && !listed()) return null;
  const name = author.displayName ?? author.userName;
  return {
    title: blog_author_meta_title({ name }, options),
    description: blog_author_meta_description({ name }, options),
  };
}

const LISTINGS = new Map([
  ["tag", tagCard],
  ["section", sectionCard],
  ["series", seriesCard],
  ["author", authorCard],
]);

export function blogCard(db: Db, path: string, locale: Locale = baseLocale): OgEntryLike | null {
  const [first = "", second, ...rest] = path.split("/");
  if (rest.length > 0) return null;
  const card = second === undefined ? postCard(db, first) : LISTINGS.get(first)?.(db, second, { locale });
  return card ? { ...card, path: localizeHref(`/blog/${path}`, { locale }) } : null;
}
