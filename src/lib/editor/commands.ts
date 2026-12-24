import { editor_link_label } from "#lib/paraglide/messages/editor_link_label.js";
import { editor_link_title } from "#lib/paraglide/messages/editor_link_title.js";
import type { Editor } from "@tiptap/core";

import { askText } from "#lib/editor/prompt.svelte.ts";

export async function toggleLink(editor: Editor): Promise<void> {
  if (editor.isActive("link")) {
    editor.chain().focus().unsetLink().run();
    return;
  }
  const url = await askText(editor_link_title(), editor_link_label());
  if (url) editor.chain().focus().setLink({ href: url }).run();
}
