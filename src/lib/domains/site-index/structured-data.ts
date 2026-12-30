import { absoluteEntryUrl } from "@hmziqrs/brand-core/site-index";
import { blogPosting, breadcrumbList, homeJsonLd, jsonLdGraph } from "@hmziqrs/brand-core/structured-data";

import { blog_title } from "#lib/paraglide/messages/blog_title.js";
import { baseLocale, type Locale } from "#lib/paraglide/runtime.js";
import site from "#lib/site.ts";

interface PostFacts {
  title: string;
  description: string;
  slug: string;
  image: string;
  publishedAt: Date;
  modifiedAt: Date;
  canonicalUrl: string | null;
  author: { name: string; handle: string } | null;
  section: { name: string; slug: string } | undefined;
  tags: string[];
}

const absolute = (path: string): string => absoluteEntryUrl(site, path);

export function homeStructuredData(description: string, locale: Locale) {
  return jsonLdGraph(homeJsonLd({ ...site, description }, { locale }));
}

export function postStructuredData(post: PostFacts) {
  const path = `/blog/${post.slug}`;
  const url = post.canonicalUrl ?? absolute(path);
  const publisher = site.author ? { name: site.author.name, url: site.author.href } : undefined;
  const author = post.author
    ? { name: post.author.name, url: absolute(`/blog/author/${post.author.handle}`) }
    : undefined;
  const section = post.section
    ? [{ name: post.section.name, url: absolute(`/blog/section/${post.section.slug}`) }]
    : [];
  return jsonLdGraph([
    blogPosting({
      headline: post.title,
      url,
      description: post.description || undefined,
      image: absolute(post.image),
      datePublished: post.publishedAt,
      dateModified: post.modifiedAt,
      author,
      publisher,
      publisherType: "person",
      keywords: post.tags,
      articleSection: post.section?.name,
      inLanguage: baseLocale,
    }),
    breadcrumbList([
      { name: site.name, url: absolute("/") },
      { name: blog_title({}, { locale: baseLocale }), url: absolute("/blog") },
      ...section,
      { name: post.title, url: absolute(path) },
    ]),
  ]);
}
