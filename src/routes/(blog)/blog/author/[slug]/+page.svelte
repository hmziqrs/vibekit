<script lang="ts">
  import Section from "@hmziqrs/brand-svelte/blocks/site/section.svelte";
  import PageIntro from "@hmziqrs/brand-svelte/blocks/site/page-intro.svelte";
  import Chip from "@hmziqrs/brand-svelte/components/chip.svelte";
  import ThemedImage from "@hmziqrs/brand-svelte/components/themed-image.svelte";

  import PostFeed from "#lib/domains/blog/post-feed.svelte";
  import { blog_all_posts } from "#lib/paraglide/messages/blog_all_posts.js";
  import { blog_author_count } from "#lib/paraglide/messages/blog_author_count.js";
  import { blog_author_empty } from "#lib/paraglide/messages/blog_author_empty.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  const { data } = $props();

  function hrefFor(page: number): string {
    return localizeHref(page > 1 ? `/blog/author/${data.author.handle}?page=${page}` : `/blog/author/${data.author.handle}`);
  }
</script>

<Section>
  <div class="flex flex-col gap-8">
    <PageIntro
      title={data.author.name}
      lede={data.author.bio ?? undefined}
      note={data.total > 0 ? blog_author_count({ count: data.total }) : undefined}
    />
    {#if data.author.image}
      <ThemedImage image={{ src: data.author.image, alt: data.author.name }} class="size-16 rounded-full object-cover" />
    {/if}
    <div class="flex flex-wrap gap-2">
      <Chip href={localizeHref("/blog")}>{blog_all_posts()}</Chip>
    </div>
    <PostFeed posts={data.posts} empty={blog_author_empty()} page={data.page} total={data.total} {hrefFor} />
  </div>
</Section>
