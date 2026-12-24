import type {} from "@tiptap/extension-table";
import { editor_block_article } from "#lib/paraglide/messages/editor_block_article.js";
import { editor_block_blockquote } from "#lib/paraglide/messages/editor_block_blockquote.js";
import { editor_block_bullet_list } from "#lib/paraglide/messages/editor_block_bullet_list.js";
import { editor_block_correction } from "#lib/paraglide/messages/editor_block_correction.js";
import { editor_block_divider } from "#lib/paraglide/messages/editor_block_divider.js";
import { editor_block_embed } from "#lib/paraglide/messages/editor_block_embed.js";
import { editor_block_fact_box } from "#lib/paraglide/messages/editor_block_fact_box.js";
import { editor_block_heading2 } from "#lib/paraglide/messages/editor_block_heading2.js";
import { editor_block_heading3 } from "#lib/paraglide/messages/editor_block_heading3.js";
import { editor_block_heading4 } from "#lib/paraglide/messages/editor_block_heading4.js";
import { editor_block_image } from "#lib/paraglide/messages/editor_block_image.js";
import { editor_block_ordered_list } from "#lib/paraglide/messages/editor_block_ordered_list.js";
import { editor_block_paragraph } from "#lib/paraglide/messages/editor_block_paragraph.js";
import { editor_block_pull_quote } from "#lib/paraglide/messages/editor_block_pull_quote.js";
import { editor_block_source } from "#lib/paraglide/messages/editor_block_source.js";
import { editor_block_table } from "#lib/paraglide/messages/editor_block_table.js";
import { editor_block_timeline } from "#lib/paraglide/messages/editor_block_timeline.js";
import { editor_block_update } from "#lib/paraglide/messages/editor_block_update.js";
import { editor_embed_label } from "#lib/paraglide/messages/editor_embed_label.js";
import { editor_note_label } from "#lib/paraglide/messages/editor_note_label.js";
import { editor_slash_article } from "#lib/paraglide/messages/editor_slash_article.js";
import { editor_slash_blockquote } from "#lib/paraglide/messages/editor_slash_blockquote.js";
import { editor_slash_bullet_list } from "#lib/paraglide/messages/editor_slash_bullet_list.js";
import { editor_slash_correction } from "#lib/paraglide/messages/editor_slash_correction.js";
import { editor_slash_divider } from "#lib/paraglide/messages/editor_slash_divider.js";
import { editor_slash_embed } from "#lib/paraglide/messages/editor_slash_embed.js";
import { editor_slash_fact_box } from "#lib/paraglide/messages/editor_slash_fact_box.js";
import { editor_slash_heading2 } from "#lib/paraglide/messages/editor_slash_heading2.js";
import { editor_slash_heading3 } from "#lib/paraglide/messages/editor_slash_heading3.js";
import { editor_slash_heading4 } from "#lib/paraglide/messages/editor_slash_heading4.js";
import { editor_slash_image } from "#lib/paraglide/messages/editor_slash_image.js";
import { editor_slash_ordered_list } from "#lib/paraglide/messages/editor_slash_ordered_list.js";
import { editor_slash_paragraph } from "#lib/paraglide/messages/editor_slash_paragraph.js";
import { editor_slash_pull_quote } from "#lib/paraglide/messages/editor_slash_pull_quote.js";
import { editor_slash_source } from "#lib/paraglide/messages/editor_slash_source.js";
import { editor_slash_table } from "#lib/paraglide/messages/editor_slash_table.js";
import { editor_slash_timeline } from "#lib/paraglide/messages/editor_slash_timeline.js";
import { editor_slash_update } from "#lib/paraglide/messages/editor_slash_update.js";
import { editor_source_label } from "#lib/paraglide/messages/editor_source_label.js";
import type { Editor } from "@tiptap/core";
import type {} from "@tiptap/starter-kit";

import { pickImage } from "#lib/editor/extensions/image-drop.ts";
import { askText } from "#lib/editor/prompt.svelte.ts";
import { detectEmbedProvider, getEmbedUrl } from "#lib/editor/utils/detect-embed-provider.ts";

export interface SlashMenuItem {
  aliases?: string[];
  command: (editor: Editor) => void;
  description: string;
  label: string;
}

async function insertEmbed(editor: Editor): Promise<void> {
  const url = await askText(editor_block_embed(), editor_embed_label());
  if (!url) return;
  const provider = detectEmbedProvider(url);
  if (provider) {
    editor
      .chain()
      .focus()
      .setEmbedBlock({ caption: "", provider: provider.name, url: getEmbedUrl(url) })
      .run();
    return;
  }
  editor.chain().focus().setLinkPreviewCard({ description: "", image: "", siteName: "", title: "", url }).run();
}

async function insertNote(editor: Editor, kind: "correction" | "update"): Promise<void> {
  const title = kind === "correction" ? editor_block_correction() : editor_block_update();
  const text = (await askText(title, editor_note_label())) ?? "";
  if (kind === "correction") editor.chain().focus().setCorrectionNote({ text }).run();
  else editor.chain().focus().setUpdateNote({ text }).run();
}

async function insertSource(editor: Editor): Promise<void> {
  const label = (await askText(editor_block_source(), editor_source_label())) ?? "";
  editor.chain().focus().setSourceBlock({ label }).run();
}

function textItems(): SlashMenuItem[] {
  return [
    {
      aliases: ["p", "text"],
      command: (e) => e.chain().focus().setParagraph().run(),
      description: editor_slash_paragraph(),
      label: editor_block_paragraph(),
    },
    {
      aliases: ["h2", "heading"],
      command: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(),
      description: editor_slash_heading2(),
      label: editor_block_heading2(),
    },
    {
      aliases: ["h3", "heading"],
      command: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(),
      description: editor_slash_heading3(),
      label: editor_block_heading3(),
    },
    {
      aliases: ["h4", "heading"],
      command: (e) => e.chain().focus().toggleHeading({ level: 4 }).run(),
      description: editor_slash_heading4(),
      label: editor_block_heading4(),
    },
    {
      aliases: ["ul", "bullet"],
      command: (e) => e.chain().focus().toggleBulletList().run(),
      description: editor_slash_bullet_list(),
      label: editor_block_bullet_list(),
    },
    {
      aliases: ["ol", "number"],
      command: (e) => e.chain().focus().toggleOrderedList().run(),
      description: editor_slash_ordered_list(),
      label: editor_block_ordered_list(),
    },
    {
      aliases: ["quote", "blockquote"],
      command: (e) => e.chain().focus().toggleBlockquote().run(),
      description: editor_slash_blockquote(),
      label: editor_block_blockquote(),
    },
  ];
}

function mediaItems(): SlashMenuItem[] {
  return [
    {
      aliases: ["pullquote", "pull"],
      command: (e) => e.chain().focus().setPullQuote({ attribution: "", text: "" }).run(),
      description: editor_slash_pull_quote(),
      label: editor_block_pull_quote(),
    },
    {
      aliases: ["facts", "info", "keyfacts"],
      command: (e) => e.chain().focus().setFactBox().run(),
      description: editor_slash_fact_box(),
      label: editor_block_fact_box(),
    },
    {
      aliases: ["image", "photo", "img"],
      command: pickImage,
      description: editor_slash_image(),
      label: editor_block_image(),
    },
    {
      aliases: ["embed", "youtube", "video", "gist"],
      command: (e) => void insertEmbed(e),
      description: editor_slash_embed(),
      label: editor_block_embed(),
    },
    {
      aliases: ["related", "link", "article"],
      command: (e) => {
        e.view.dom.dispatchEvent(new CustomEvent("open-article-search", { bubbles: true }));
      },
      description: editor_slash_article(),
      label: editor_block_article(),
    },
  ];
}

function referenceItems(): SlashMenuItem[] {
  return [
    {
      aliases: ["correction", "errata"],
      command: (e) => void insertNote(e, "correction"),
      description: editor_slash_correction(),
      label: editor_block_correction(),
    },
    {
      aliases: ["update", "note"],
      command: (e) => void insertNote(e, "update"),
      description: editor_slash_update(),
      label: editor_block_update(),
    },
    {
      aliases: ["table", "grid"],
      command: (e) => {
        e.chain().focus().insertTable({ cols: 3, rows: 3, withHeaderRow: true }).run();
      },
      description: editor_slash_table(),
      label: editor_block_table(),
    },
    {
      aliases: ["divider", "separator"],
      command: (e) => {
        e.chain().focus().setHorizontalRule().run();
      },
      description: editor_slash_divider(),
      label: editor_block_divider(),
    },
    {
      aliases: ["timeline", "events"],
      command: (e) => e.chain().focus().setTimelineBlock().run(),
      description: editor_slash_timeline(),
      label: editor_block_timeline(),
    },
    {
      aliases: ["source", "reference", "ref"],
      command: (e) => void insertSource(e),
      description: editor_slash_source(),
      label: editor_block_source(),
    },
  ];
}

export function slashItems(query: string): SlashMenuItem[] {
  const all = [...textItems(), ...mediaItems(), ...referenceItems()];
  if (!query) return all;
  const lower = query.toLowerCase();
  return all.filter(
    (item) =>
      item.label.toLowerCase().includes(lower) ||
      item.description.toLowerCase().includes(lower) ||
      item.aliases?.some((alias) => alias.includes(lower)),
  );
}
