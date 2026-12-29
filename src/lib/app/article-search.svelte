<script lang="ts">
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Dialog from "@hmziqrs/brand-svelte/ui/dialog";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import type { Editor } from "@tiptap/core";

  import { article_embed_section } from "#lib/paraglide/messages/article_embed_section.js";
  import { article_empty } from "#lib/paraglide/messages/article_empty.js";
  import { article_reference_card } from "#lib/paraglide/messages/article_reference_card.js";
  import { article_search_label } from "#lib/paraglide/messages/article_search_label.js";
  import { article_search_placeholder } from "#lib/paraglide/messages/article_search_placeholder.js";
  import { article_searching } from "#lib/paraglide/messages/article_searching.js";
  import { article_title } from "#lib/paraglide/messages/article_title.js";

  interface Props {
    editor: Editor
    onClose: () => void
  }

  let { editor, onClose }: Props = $props()
  let query = $state('')
  let results = $state<{ id: string; matchSnippet: string | null; slug: string; title: string }[]>([])
  let loading = $state(false)

  $effect(() => {
    if (query.length < 2) {
      results = []
      loading = false
      return
    }
    loading = true
    const controller = new AbortController()
    const searchTimer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/blog/search?q=${encodeURIComponent(query)}`, { signal: controller.signal })
        if (!res.ok) throw new Error('Failed')
        const { results: fetched } = (await res.json()) as { results: typeof results }
        results = fetched
        loading = false
      } catch {
        if (controller.signal.aborted) return
        results = []
        loading = false
      }
    }, 300)
    return () => {
      clearTimeout(searchTimer)
      controller.abort()
    }
  })

  function insertAsRelated(result: (typeof results)[number]) {
    editor.chain().focus().setRelatedArticle({
      articleId: result.id,
      excerpt: result.matchSnippet ?? '',
      slug: result.slug,
      title: result.title,
    }).run()
    onClose()
  }

  function insertAsEmbed(result: (typeof results)[number]) {
    editor.chain().focus().setArticleSectionEmbed({
      articleId: result.id,
      articleSlug: result.slug,
      articleTitle: result.title,
      content: result.matchSnippet ?? '',
    }).run()
    onClose()
  }
</script>

<Dialog.Root open onOpenChange={(next) => !next && onClose()}>
  <Dialog.Content class="sm:max-w-lg">
    <Dialog.Header>
      <Dialog.Title>{article_title()}</Dialog.Title>
    </Dialog.Header>
    <Input bind:value={query} placeholder={article_search_placeholder()} aria-label={article_search_label()} />

    {#if loading}
      <p class="py-4 text-center text-sm text-muted-foreground">{article_searching()}</p>
    {:else if query.length >= 2 && results.length === 0}
      <p class="py-4 text-center text-sm text-muted-foreground">{article_empty()}</p>
    {:else}
      <ul class="flex max-h-64 flex-col gap-2 overflow-y-auto">
        {#each results as result (result.id)}
          <li class="flex flex-col gap-2 rounded-card border p-3">
            <p class="text-sm font-medium">{result.title}</p>
            {#if result.matchSnippet}
              <p class="line-clamp-1 text-sm text-muted-foreground">{result.matchSnippet}</p>
            {/if}
            <div class="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onclick={() => insertAsRelated(result)}>
                {article_reference_card()}
              </Button>
              <Button variant="outline" size="sm" onclick={() => insertAsEmbed(result)}>{article_embed_section()}</Button>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </Dialog.Content>
</Dialog.Root>
