<script lang="ts">
  import { editor_attribution_add } from "#lib/paraglide/messages/editor_attribution_add.js";
  import { editor_attribution_label } from "#lib/paraglide/messages/editor_attribution_label.js";
  import { editor_quote_add } from "#lib/paraglide/messages/editor_quote_add.js";
  import { editor_quote_label } from "#lib/paraglide/messages/editor_quote_label.js";
  import InlineEdit from "#lib/editor/nodeviews/inline-edit.svelte";

  interface Props {
    text?: string;
    attribution?: string;
    onUpdateAttrs: (attrs: Record<string, unknown>) => void;
  }

  let { text = "", attribution = "", onUpdateAttrs }: Props = $props();
</script>

<blockquote class="border-brand bg-muted my-4 border-s-4 py-4 ps-4 pe-6" contenteditable="false">
  <InlineEdit
    value={text}
    empty={editor_quote_add()}
    label={editor_quote_label()}
    multiline
    class="text-start text-lg italic"
    onSave={(value) => onUpdateAttrs({ text: value })}
  />
  <InlineEdit
    value={attribution}
    display={`— ${attribution}`}
    empty={editor_attribution_add()}
    label={editor_attribution_label()}
    class="text-muted-foreground mt-2 text-start text-sm"
    onSave={(value) => onUpdateAttrs({ attribution: value })}
  />
</blockquote>
