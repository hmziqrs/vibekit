interface SitemapPost {
  slug: string;
  publishedAt: Date | null;
  updatedAt: Date;
}

export interface BlogSitemap {
  posts: SitemapPost[];
  tags: { slug: string }[];
  sections: { slug: string }[];
  series: { slug: string }[];
  authors: { handle: string }[];
}
