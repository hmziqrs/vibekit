<script lang="ts">
  import { editor_fact_box_default } from "#lib/paraglide/messages/editor_fact_box_default.js";
  import { editor_fact_box_title } from "#lib/paraglide/messages/editor_fact_box_title.js";
  import InlineEdit from "#lib/editor/nodeviews/inline-edit.svelte";

  interface Props {
    title: string;
    onUpdateAttrs: (attrs: Record<string, unknown>) => void;
  }

  let { title, onUpdateAttrs }: Props = $props();
</script>

<div contenteditable="false">
  <InlineEdit
    value={title}
    empty={editor_fact_box_default()}
    label={editor_fact_box_title()}
    class="pb-2 text-start text-sm font-semibold"
    onSave={(value) => onUpdateAttrs({ title: value || editor_fact_box_default() })}
  />
</div>
