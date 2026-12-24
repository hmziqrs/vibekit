<script lang="ts">
  import { editor_note_add } from "#lib/paraglide/messages/editor_note_add.js";
  import { editor_note_correction } from "#lib/paraglide/messages/editor_note_correction.js";
  import { editor_note_label } from "#lib/paraglide/messages/editor_note_label.js";
  import { editor_note_update } from "#lib/paraglide/messages/editor_note_update.js";
  import InlineEdit from "#lib/editor/nodeviews/inline-edit.svelte";
  import { cn } from "#lib/utils.ts";

  interface Props {
    type: "correction" | "update";
    text?: string;
    onUpdateAttrs: (attrs: Record<string, unknown>) => void;
  }

  let { text = "", type, onUpdateAttrs }: Props = $props();

  const correction = $derived(type === "correction");
</script>

<div
  class={cn("bg-muted my-4 border-s-4 py-3 ps-4 pe-6", correction ? "border-s-warning" : "border-s-brand")}
  contenteditable="false"
>
  <span class={cn("text-sm font-semibold", correction ? "text-warning" : "text-brand-ink")}>
    {correction ? editor_note_correction() : editor_note_update()}
  </span>
  <InlineEdit
    value={text}
    empty={editor_note_add()}
    label={editor_note_label()}
    multiline
    class="mt-1 text-start text-sm"
    onSave={(value) => onUpdateAttrs({ text: value })}
  />
</div>
