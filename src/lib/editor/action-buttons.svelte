<script lang="ts">
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import type { Editor } from "@tiptap/core";

  import type { EditorAction } from "#lib/editor/actions.ts";

  let { editor, actions }: { editor: Editor | null; actions: EditorAction[] } = $props();
</script>

{#each actions as item (item.label)}
  {const Icon = $derived(item.icon)}
  {const active = $derived(editor ? (item.isActive?.(editor) ?? false) : false)}
  <Button
    variant={active ? "secondary" : "ghost"}
    size="icon-sm"
    disabled={!editor || (item.disabled?.(editor) ?? false)}
    onclick={() => editor && item.action(editor)}
    title={item.label()}
    aria-label={item.label()}
    aria-pressed={item.isActive ? active : undefined}
  >
    <Icon class="size-4" aria-hidden="true" />
  </Button>
{/each}
