<script lang="ts">
  import Section from "@hmziqrs/brand-svelte/blocks/site/section.svelte";
  import PageIntro from "@hmziqrs/brand-svelte/blocks/site/page-intro.svelte";
  import Chip from "@hmziqrs/brand-svelte/components/chip.svelte";
  import ThemedImage from "@hmziqrs/brand-svelte/components/themed-image.svelte";

  import PostFeed from "#lib/domains/blog/post-feed.svelte";
  import { blog_all_posts } from "#lib/paraglide/messages/blog_all_posts.js";
  import { blog_no_posts } from "#lib/paraglide/messages/blog_no_posts.js";
  import { blog_series_count } from "#lib/paraglide/messages/blog_series_count.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  const { data } = $props();


</script>

<Section>
  <div class="flex flex-col gap-8">
    <PageIntro
      title={data.series.name}
      lede={data.series.description ?? undefined}
      note={blog_series_count({ count: data.posts.length })}
    />
    {#if data.series.coverImageUrl}
      <ThemedImage image={{ src: data.series.coverImageUrl, alt: data.series.name }} class="w-full rounded-card" />
    {/if}
    <div class="flex flex-wrap gap-2">
      <Chip href={localizeHref("/blog")}>{blog_all_posts()}</Chip>
    </div>
    <PostFeed posts={data.posts} empty={blog_no_posts()} numbered />
  </div>
</Section>
