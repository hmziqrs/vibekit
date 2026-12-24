<script lang="ts">
  import { editor_action_export } from "#lib/paraglide/messages/editor_action_export.js";
  import { editor_action_import } from "#lib/paraglide/messages/editor_action_import.js";
  import { editor_block_image } from "#lib/paraglide/messages/editor_block_image.js";
  import { editor_block_table } from "#lib/paraglide/messages/editor_block_table.js";
  import { Separator } from "@hmziqrs/brand-svelte/ui/separator";
  import FileDown from "@lucide/svelte/icons/file-down";
  import FileUp from "@lucide/svelte/icons/file-up";
  import ImagePlus from "@lucide/svelte/icons/image-plus";
  import Table from "@lucide/svelte/icons/table";
  import type { Editor } from "@tiptap/core";

  import ActionButtons from "#lib/editor/action-buttons.svelte";
  import * as actions from "#lib/editor/actions.ts";
  import { pickImage } from "#lib/editor/extensions/image-drop.ts";
  import { exportToMarkdown } from "#lib/editor/utils/markdown-export.ts";
  import { importMarkdown } from "#lib/editor/utils/markdown-import.ts";

  let { editor }: { editor: Editor | null } = $props();

  function handleExportMd(e: Editor) {
    const url = URL.createObjectURL(new Blob([exportToMarkdown(e.getHTML())], { type: "text/markdown" }));
    const anchor = document.createElement("a");
    anchor.download = "article.md";
    anchor.href = url;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function handleImportMd(e: Editor) {
    const input = document.createElement("input");
    input.accept = ".md,.markdown,.txt";
    input.type = "file";
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      e.commands.setContent(await importMarkdown(await file.text()));
    });
    input.click();
  }

  const groups: actions.EditorAction[][] = [
    [actions.undo, actions.redo],
    [actions.paragraph, actions.heading2, actions.heading3, actions.heading4],
    [actions.bold, actions.italic, actions.underline, actions.strike],
    [actions.bulletList, actions.orderedList, actions.blockquote],
    [actions.alignLeft, actions.alignCenter, actions.alignRight],
    [
      actions.link,
      { action: pickImage, icon: ImagePlus, label: editor_block_image },
      {
        action: (e) => e.chain().focus().insertTable({ cols: 3, rows: 3, withHeaderRow: true }).run(),
        icon: Table,
        label: editor_block_table,
      },
    ],
    [actions.clearFormatting],
    [
      { action: handleImportMd, icon: FileUp, label: editor_action_import },
      { action: handleExportMd, icon: FileDown, label: editor_action_export },
    ],
  ];
</script>

<div class="border-border bg-card flex flex-wrap items-center gap-1 border-b p-2">
  {#each groups as group, index (index)}
    {#if index > 0}
      <Separator orientation="vertical" class="h-6" />
    {/if}
    <ActionButtons {editor} actions={group} />
  {/each}
</div>
