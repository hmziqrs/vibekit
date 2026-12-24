import { Extension } from "@tiptap/core";
import { Suggestion } from "@tiptap/suggestion";

import { slashItems, type SlashMenuItem } from "#lib/editor/slash-items.ts";
import { SlashPopup } from "#lib/editor/slash-popup.ts";

export interface SlashCommandOptions {
  HTMLAttributes: Record<string, unknown>;
}

export const SlashCommand = Extension.create<SlashCommandOptions>({
  addProseMirrorPlugins() {
    return [
      Suggestion<SlashMenuItem, SlashMenuItem>({
        char: "/",
        command: ({ editor, range, props }) => {
          editor.chain().focus().deleteRange(range).run();
          props.command(editor);
        },
        editor: this.editor,
        items: ({ query }) => slashItems(query),
        render: () => {
          const popup = new SlashPopup();
          return {
            onExit: () => popup.onExit(),
            onKeyDown: (props) => popup.onKeyDown(props),
            onStart: (props) => popup.onStart(props),
            onUpdate: (props) => popup.onUpdate(props),
          };
        },
      }),
    ];
  },

  name: "slashCommand",
});
