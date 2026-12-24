<script lang="ts">
  import type { Editor } from '@tiptap/core'
  import { toc_empty } from "#lib/paraglide/messages/toc_empty.js";
  import { toc_title } from "#lib/paraglide/messages/toc_title.js";
  import { extractToc, type TocItem } from '#lib/editor/utils/extract-toc.ts'

  interface Props {
    editor: Editor | null
  }

  let { editor }: Props = $props()
  let items = $state<TocItem[]>([])

  $effect(() => {
    if (!editor) return
    const handler = () => {
      const json = editor.getJSON()
      items = extractToc(json)
    }
    editor.on('update', handler)
    handler()
    return () => {
      editor.off('update', handler)
    }
  })

  function scrollTo(item: TocItem) {
    const headings = document.querySelectorAll('.ProseMirror h2, .ProseMirror h3, .ProseMirror h4')
    for (const h of headings) {
      if (h.textContent?.trim() === item.text) {
        h.scrollIntoView({ behavior: 'smooth', block: 'start' })
        break
      }
    }
  }

  function indentClass(level: number): string {
    if (level === 3) return "ps-3";
    if (level === 4) return "ps-6";
    return "";
  }
</script>

<div class="flex flex-col gap-3">
  <h3 class="text-sm font-medium text-muted-foreground">{toc_title()}</h3>

  {#if items.length === 0}
    <p class="text-sm text-muted-foreground">{toc_empty()}</p>
  {:else}
    <nav class="flex flex-col gap-1" aria-label={toc_title()}>
      {#each items as item (item.id)}
        <button
          type="button"
          onclick={() => scrollTo(item)}
          class="w-full truncate text-start text-sm text-muted-foreground hover:text-brand-ink {indentClass(item.level)}"
          title={item.text}
        >
          {item.text}
        </button>
      {/each}
    </nav>
  {/if}
</div>
