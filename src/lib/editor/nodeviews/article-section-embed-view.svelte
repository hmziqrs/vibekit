<script lang="ts">
  import { editor_embed_empty } from "#lib/paraglide/messages/editor_embed_empty.js";
  import { editor_embed_from } from "#lib/paraglide/messages/editor_embed_from.js";
  import { editor_untitled_article } from "#lib/paraglide/messages/editor_untitled_article.js";
  import Prose from "@hmziqrs/brand-svelte/blocks/site/prose.svelte";
  import Link from "@lucide/svelte/icons/link";

  import { sanitizeHtml } from "#lib/sanitize-html.ts";

  interface Props {
    articleId: string;
    articleSlug: string;
    articleTitle: string;
    content: string;
    onUpdateAttrs: (attrs: Record<string, unknown>) => void;
  }

  let { articleSlug, articleTitle, content }: Props = $props();

  const safeContent = $derived(sanitizeHtml(content));
</script>

<div class="border-border rounded-card my-4 overflow-hidden border" contenteditable="false">
  <div class="border-border bg-muted flex items-center gap-2 border-b px-3 py-2 text-xs">
    <Link class="text-brand-ink size-3" aria-hidden="true" />
    <span class="text-brand-ink font-medium">{editor_embed_from()}</span>
    <a href="/blog/{articleSlug}" target="_blank" rel="noopener noreferrer" class="text-brand-ink truncate hover:underline">
      {articleTitle || editor_untitled_article()}
    </a>
  </div>
  {#if content}
    <Prose class="px-4 py-3">
      {@html safeContent}
    </Prose>
  {:else}
    <p class="text-muted-foreground px-4 py-3 text-sm italic">{editor_embed_empty()}</p>
  {/if}
</div>
