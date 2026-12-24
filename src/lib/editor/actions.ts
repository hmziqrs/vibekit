import type {} from "@tiptap/extension-text-align";
import { editor_action_align_center } from "#lib/paraglide/messages/editor_action_align_center.js";
import { editor_action_align_left } from "#lib/paraglide/messages/editor_action_align_left.js";
import { editor_action_align_right } from "#lib/paraglide/messages/editor_action_align_right.js";
import { editor_action_bold } from "#lib/paraglide/messages/editor_action_bold.js";
import { editor_action_clear } from "#lib/paraglide/messages/editor_action_clear.js";
import { editor_action_italic } from "#lib/paraglide/messages/editor_action_italic.js";
import { editor_action_link } from "#lib/paraglide/messages/editor_action_link.js";
import { editor_action_redo } from "#lib/paraglide/messages/editor_action_redo.js";
import { editor_action_strike } from "#lib/paraglide/messages/editor_action_strike.js";
import { editor_action_underline } from "#lib/paraglide/messages/editor_action_underline.js";
import { editor_action_undo } from "#lib/paraglide/messages/editor_action_undo.js";
import { editor_block_blockquote } from "#lib/paraglide/messages/editor_block_blockquote.js";
import { editor_block_bullet_list } from "#lib/paraglide/messages/editor_block_bullet_list.js";
import { editor_block_heading2 } from "#lib/paraglide/messages/editor_block_heading2.js";
import { editor_block_heading3 } from "#lib/paraglide/messages/editor_block_heading3.js";
import { editor_block_heading4 } from "#lib/paraglide/messages/editor_block_heading4.js";
import { editor_block_ordered_list } from "#lib/paraglide/messages/editor_block_ordered_list.js";
import { editor_block_paragraph } from "#lib/paraglide/messages/editor_block_paragraph.js";
import AlignCenter from "@lucide/svelte/icons/align-center";
import AlignLeft from "@lucide/svelte/icons/align-left";
import AlignRight from "@lucide/svelte/icons/align-right";
import Bold from "@lucide/svelte/icons/bold";
import Heading2 from "@lucide/svelte/icons/heading-2";
import Heading3 from "@lucide/svelte/icons/heading-3";
import Heading4 from "@lucide/svelte/icons/heading-4";
import Italic from "@lucide/svelte/icons/italic";
import Link from "@lucide/svelte/icons/link";
import List from "@lucide/svelte/icons/list";
import ListOrdered from "@lucide/svelte/icons/list-ordered";
import Pilcrow from "@lucide/svelte/icons/pilcrow";
import Quote from "@lucide/svelte/icons/quote";
import Redo2 from "@lucide/svelte/icons/redo-2";
import RemoveFormatting from "@lucide/svelte/icons/remove-formatting";
import Strikethrough from "@lucide/svelte/icons/strikethrough";
import Underline from "@lucide/svelte/icons/underline";
import Undo2 from "@lucide/svelte/icons/undo-2";
import type { Editor } from "@tiptap/core";
import type {} from "@tiptap/starter-kit";

import { toggleLink } from "#lib/editor/commands.ts";

export interface EditorAction {
  icon: typeof Bold;
  label: () => string;
  action: (editor: Editor) => void;
  isActive?: (editor: Editor) => boolean;
  disabled?: (editor: Editor) => boolean;
}

function heading(level: 2 | 3 | 4, icon: typeof Bold, label: () => string): EditorAction {
  return {
    action: (e) => e.chain().focus().toggleHeading({ level }).run(),
    icon,
    isActive: (e) => e.isActive("heading", { level }),
    label,
  };
}

function align(value: "left" | "center" | "right", icon: typeof Bold, label: () => string): EditorAction {
  return {
    action: (e) => {
      e.chain().focus().setTextAlign(value).run();
    },
    icon,
    isActive: (e) => e.isActive({ textAlign: value }),
    label,
  };
}

export const undo: EditorAction = {
  action: (e) => e.chain().focus().undo().run(),
  disabled: (e) => !e.can().undo(),
  icon: Undo2,
  label: editor_action_undo,
};
export const redo: EditorAction = {
  action: (e) => e.chain().focus().redo().run(),
  disabled: (e) => !e.can().redo(),
  icon: Redo2,
  label: editor_action_redo,
};
export const paragraph: EditorAction = {
  action: (e) => e.chain().focus().setParagraph().run(),
  icon: Pilcrow,
  isActive: (e) => e.isActive("paragraph") && !e.isActive("heading"),
  label: editor_block_paragraph,
};
export const heading2 = heading(2, Heading2, editor_block_heading2);
export const heading3 = heading(3, Heading3, editor_block_heading3);
export const heading4 = heading(4, Heading4, editor_block_heading4);
export const bold: EditorAction = {
  action: (e) => e.chain().focus().toggleBold().run(),
  icon: Bold,
  isActive: (e) => e.isActive("bold"),
  label: editor_action_bold,
};
export const italic: EditorAction = {
  action: (e) => e.chain().focus().toggleItalic().run(),
  icon: Italic,
  isActive: (e) => e.isActive("italic"),
  label: editor_action_italic,
};
export const underline: EditorAction = {
  action: (e) => e.chain().focus().toggleUnderline().run(),
  icon: Underline,
  isActive: (e) => e.isActive("underline"),
  label: editor_action_underline,
};
export const strike: EditorAction = {
  action: (e) => e.chain().focus().toggleStrike().run(),
  icon: Strikethrough,
  isActive: (e) => e.isActive("strike"),
  label: editor_action_strike,
};
export const bulletList: EditorAction = {
  action: (e) => e.chain().focus().toggleBulletList().run(),
  icon: List,
  isActive: (e) => e.isActive("bulletList"),
  label: editor_block_bullet_list,
};
export const orderedList: EditorAction = {
  action: (e) => e.chain().focus().toggleOrderedList().run(),
  icon: ListOrdered,
  isActive: (e) => e.isActive("orderedList"),
  label: editor_block_ordered_list,
};
export const blockquote: EditorAction = {
  action: (e) => e.chain().focus().toggleBlockquote().run(),
  icon: Quote,
  isActive: (e) => e.isActive("blockquote"),
  label: editor_block_blockquote,
};
export const link: EditorAction = {
  action: (e) => void toggleLink(e),
  icon: Link,
  isActive: (e) => e.isActive("link"),
  label: editor_action_link,
};
export const clearFormatting: EditorAction = {
  action: (e) => e.chain().focus().clearNodes().unsetAllMarks().run(),
  icon: RemoveFormatting,
  label: editor_action_clear,
};
export const alignLeft = align("left", AlignLeft, editor_action_align_left);
export const alignCenter = align("center", AlignCenter, editor_action_align_center);
export const alignRight = align("right", AlignRight, editor_action_align_right);
