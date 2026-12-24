<script lang="ts">
  import { editor_related_heading } from "#lib/paraglide/messages/editor_related_heading.js";
  import { editor_related_id } from "#lib/paraglide/messages/editor_related_id.js";
  import { editor_untitled_article } from "#lib/paraglide/messages/editor_untitled_article.js";
  interface Props {
    articleId?: string;
    excerpt?: string;
    slug?: string;
    title?: string;
    onUpdateAttrs: (attrs: Record<string, unknown>) => void;
  }

  let { articleId = "", excerpt = "", slug = "", title = "" }: Props = $props();
</script>

<div class="border-border bg-card rounded-card my-4 flex flex-col gap-1 border p-4" contenteditable="false">
  <div class="text-muted-foreground text-xs">{editor_related_heading()}</div>
  {#if title}
    <a href="/blog/{slug}" class="text-base font-medium hover:underline">{title}</a>
  {:else}
    <p class="text-muted-foreground text-base">{editor_untitled_article()}</p>
  {/if}
  {#if excerpt}
    <p class="text-muted-foreground text-sm">{excerpt}</p>
  {/if}
  {#if slug}
    <p class="text-muted-foreground text-xs"><bdi>{`/blog/${slug}`}</bdi></p>
  {/if}
  {#if articleId}
    <p class="text-muted-foreground text-xs">{editor_related_id({ id: articleId })}</p>
  {/if}
</div>
