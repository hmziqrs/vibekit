<script lang="ts">
  import PostList from "@hmziqrs/brand-svelte/blocks/content/post-list.svelte";
  import PagerLink from "@hmziqrs/brand-svelte/components/pager-link.svelte";

  import { blog_list_range } from "#lib/paraglide/messages/blog_list_range.js";
  import { blog_pager_label } from "#lib/paraglide/messages/blog_pager_label.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  interface FeedPost {
    coverImageUrl: string | null;
    createdAt?: Date | number;
    excerpt: string | null;
    publishedAt: Date | number | null;
    readingTime?: number;
    slug: string;
    title: string;
  }

  interface Props {
    posts: FeedPost[];
    empty: string;
    page?: number;
    total?: number;
    pageSize?: number;
    numbered?: boolean;
    hrefFor?: (page: number) => string;
  }

  const { posts, empty, page = 1, total = 0, pageSize = 10, numbered = false, hrefFor }: Props = $props();

  const totalPages = $derived(Math.ceil(total / pageSize));
  const items = $derived(
    posts.map((post, index) => ({
      title: post.title,
      summary: post.excerpt ?? undefined,
      date: new Date(post.publishedAt ?? post.createdAt ?? 0),
      minutes: post.readingTime,
      href: localizeHref(`/blog/${post.slug}`),
      number: numbered ? index + 1 : undefined,
      cover: post.coverImageUrl ? { src: post.coverImageUrl, alt: post.title } : undefined,
    })),
  );
  const variant = $derived(items.some((item) => item.cover) ? "pictures" : "cards");
</script>

<div class="flex flex-col gap-8">
  {#if hrefFor && total > 0 && posts.length > 0}
    <p class="text-sm text-muted-foreground">
      {blog_list_range({ start: (page - 1) * pageSize + 1, end: Math.min(page * pageSize, total), total })}
    </p>
  {/if}

  <PostList posts={items} {variant} {empty} as="h2" />

  {#if hrefFor && totalPages > 1}
    <nav aria-label={blog_pager_label()} class="flex justify-between gap-4">
      <div>{#if page > 1}<PagerLink href={hrefFor(page - 1)} kind="prev" />{/if}</div>
      <div>{#if page < totalPages}<PagerLink href={hrefFor(page + 1)} kind="next" />{/if}</div>
    </nav>
  {/if}
</div>
