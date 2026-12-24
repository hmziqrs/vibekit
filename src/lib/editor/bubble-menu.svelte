<script lang="ts">
  import { editor_action_link_preview } from "#lib/paraglide/messages/editor_action_link_preview.js";
  import Eye from "@lucide/svelte/icons/eye";
  import type { Editor } from "@tiptap/core";

  import ActionButtons from "#lib/editor/action-buttons.svelte";
  import * as actions from "#lib/editor/actions.ts";

  let { editor }: { editor: Editor | null } = $props();

  function fetchLinkPreview(e: Editor) {
    const href = e.getAttributes("link")["href"] as string | undefined;
    if (!href) return;
    e.chain().focus().setLinkPreviewCard({ description: "", image: "", siteName: "", title: "", url: href }).run();
  }

  const items: actions.EditorAction[] = [
    actions.bold,
    actions.italic,
    actions.underline,
    actions.strike,
    actions.blockquote,
    actions.link,
    { action: fetchLinkPreview, icon: Eye, label: editor_action_link_preview },
  ];
</script>

<div class="border-border bg-popover rounded-overlay shadow-overlay flex items-center gap-1 border p-1">
  <ActionButtons {editor} actions={items} />
</div>
