<script lang="ts">
  import type { Editor } from "@tiptap/core";

  import ActionButtons from "#lib/editor/action-buttons.svelte";
  import * as actions from "#lib/editor/actions.ts";

  let { editor }: { editor: Editor | null } = $props();

  const items = [
    actions.paragraph,
    actions.heading2,
    actions.heading3,
    actions.bulletList,
    actions.orderedList,
    actions.blockquote,
  ];
</script>

<div class="border-border bg-popover rounded-overlay shadow-overlay flex items-center gap-1 border p-1">
  <ActionButtons {editor} actions={items} />
</div>
