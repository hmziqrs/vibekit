<script lang="ts">
  import Section from "@hmziqrs/brand-svelte/blocks/site/section.svelte";
  import PageIntro from "@hmziqrs/brand-svelte/blocks/site/page-intro.svelte";
  import Chip from "@hmziqrs/brand-svelte/components/chip.svelte";

  import PostFeed from "#lib/domains/blog/post-feed.svelte";
  import { blog_all_posts } from "#lib/paraglide/messages/blog_all_posts.js";
  import { blog_tag_empty } from "#lib/paraglide/messages/blog_tag_empty.js";
  import { blog_tag_title } from "#lib/paraglide/messages/blog_tag_title.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  const { data } = $props();

  function hrefFor(page: number): string {
    return localizeHref(page > 1 ? `/blog/tag/${data.tag.slug}?page=${page}` : `/blog/tag/${data.tag.slug}`);
  }
</script>

<Section>
  <div class="flex flex-col gap-8">
    <PageIntro title={blog_tag_title({ name: data.tag.name })} />
    <div class="flex flex-wrap gap-2">
      <Chip href={localizeHref("/blog")}>{blog_all_posts()}</Chip>
      {#each data.tags as tag (tag.slug)}
        <Chip href={localizeHref(`/blog/tag/${tag.slug}`)} aria-current={data.tag.slug === tag.slug ? "page" : undefined} class={data.tag.slug === tag.slug ? "border-foreground font-semibold" : undefined}>{tag.name}</Chip>
      {/each}
    </div>
    <PostFeed posts={data.posts} empty={blog_tag_empty()} page={data.page} total={data.total} {hrefFor} />
  </div>
</Section>
