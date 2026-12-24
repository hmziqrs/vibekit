<script lang="ts">
  import Section from "@hmziqrs/brand-svelte/blocks/site/section.svelte";
  import PageIntro from "@hmziqrs/brand-svelte/blocks/site/page-intro.svelte";
  import SearchBox from "@hmziqrs/brand-svelte/blocks/site/search-box.svelte";
  import Chip from "@hmziqrs/brand-svelte/components/chip.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import X from "@lucide/svelte/icons/x";

  import PostFeed from "#lib/domains/blog/post-feed.svelte";
  import { blog_filter_clear_search } from "#lib/paraglide/messages/blog_filter_clear_search.js";
  import { blog_filter_clear_tag } from "#lib/paraglide/messages/blog_filter_clear_tag.js";
  import { blog_filter_search } from "#lib/paraglide/messages/blog_filter_search.js";
  import { blog_filter_tag } from "#lib/paraglide/messages/blog_filter_tag.js";
  import { blog_no_posts } from "#lib/paraglide/messages/blog_no_posts.js";
  import { blog_no_results } from "#lib/paraglide/messages/blog_no_results.js";
  import { blog_search_label } from "#lib/paraglide/messages/blog_search_label.js";
  import { blog_search_submit } from "#lib/paraglide/messages/blog_search_submit.js";
  import { blog_title } from "#lib/paraglide/messages/blog_title.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  const { data } = $props();

  function listHref(filters: { q?: string | null; tag?: string | null; page?: number }): string {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.tag) params.set("tag", filters.tag);
    if (filters.page && filters.page > 1) params.set("page", String(filters.page));
    const query = params.toString();
    return localizeHref(query ? `/blog?${query}` : "/blog");
  }
</script>

<Section>
  <div class="flex flex-col gap-8">
    <PageIntro title={blog_title()} />

    <form method="GET" action={localizeHref("/blog")} class="flex flex-wrap gap-2">
      {#key data.q}
        <SearchBox label={blog_search_label()} name="q" value={data.q ?? ""} />
      {/key}
      <Button type="submit" size="lg">{blog_search_submit()}</Button>
    </form>

    {#if data.q || data.tag}
      <div class="flex flex-wrap items-center gap-2">
        {#if data.q}
          <Chip href={listHref({ tag: data.tag })} aria-label={blog_filter_clear_search()}>
            {blog_filter_search({ query: data.q })}
            <X class="size-3" aria-hidden="true" />
          </Chip>
        {/if}
        {#if data.tag}
          <Chip href={listHref({ q: data.q })} aria-label={blog_filter_clear_tag()}>
            {blog_filter_tag({ tag: data.tag })}
            <X class="size-3" aria-hidden="true" />
          </Chip>
        {/if}
      </div>
    {/if}

    {#if data.tags.length > 0}
      <div class="flex flex-wrap gap-2">
        {#each data.tags as tag (tag.slug)}
          <Chip href={localizeHref(`/blog/tag/${tag.slug}`)} aria-current={data.tag === tag.slug ? "page" : undefined} class={data.tag === tag.slug ? "border-foreground font-semibold" : undefined}>{tag.name}</Chip>
        {/each}
      </div>
    {/if}

    <PostFeed
      posts={data.posts}
      empty={data.q || data.tag ? blog_no_results() : blog_no_posts()}
      page={data.page}
      total={data.total}
      hrefFor={(page) => listHref({ q: data.q, tag: data.tag, page })}
    />
  </div>
</Section>
