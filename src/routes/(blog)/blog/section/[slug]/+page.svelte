<script lang="ts">
  import Section from "@hmziqrs/brand-svelte/blocks/site/section.svelte";
  import PageIntro from "@hmziqrs/brand-svelte/blocks/site/page-intro.svelte";
  import Chip from "@hmziqrs/brand-svelte/components/chip.svelte";

  import PostFeed from "#lib/domains/blog/post-feed.svelte";
  import { blog_all_posts } from "#lib/paraglide/messages/blog_all_posts.js";
  import { blog_section_empty } from "#lib/paraglide/messages/blog_section_empty.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  const { data } = $props();

  function hrefFor(page: number): string {
    return localizeHref(page > 1 ? `/blog/section/${data.section.slug}?page=${page}` : `/blog/section/${data.section.slug}`);
  }
</script>

<Section>
  <div class="flex flex-col gap-8">
    <PageIntro title={data.section.name} lede={data.section.description ?? undefined} />
    <div class="flex flex-wrap gap-2">
      <Chip href={localizeHref("/blog")}>{blog_all_posts()}</Chip>
      {#each data.sections as section (section.slug)}
        <Chip href={localizeHref(`/blog/section/${section.slug}`)} aria-current={data.section.slug === section.slug ? "page" : undefined} class={data.section.slug === section.slug ? "border-foreground font-semibold" : undefined}>
          {section.name}
        </Chip>
      {/each}
    </div>
    <PostFeed posts={data.posts} empty={blog_section_empty()} page={data.page} total={data.total} {hrefFor} />
  </div>
</Section>
