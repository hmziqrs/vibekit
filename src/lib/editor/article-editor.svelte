<script lang="ts">
  import { editor_character_count } from "#lib/paraglide/messages/editor_character_count.js";
  import { editor_placeholder } from "#lib/paraglide/messages/editor_placeholder.js";
  import { editor_reading_time } from "#lib/paraglide/messages/editor_reading_time.js";
  import { editor_word_count } from "#lib/paraglide/messages/editor_word_count.js";
  import { Editor } from '@tiptap/core'
  import { StarterKit } from '@tiptap/starter-kit'
  import { untrack } from 'svelte'
  import { BubbleMenu } from '@tiptap/extension-bubble-menu'
  import { FloatingMenu } from '@tiptap/extension-floating-menu'
  import { Link } from '@tiptap/extension-link'
  import { Image } from '@tiptap/extension-image'
  import { Placeholder } from '@tiptap/extension-placeholder'
  import { Typography } from '@tiptap/extension-typography'
  import { TextAlign } from '@tiptap/extension-text-align'
  import { Underline } from '@tiptap/extension-underline'
  import { Table } from '@tiptap/extension-table'
  import { TableRow } from '@tiptap/extension-table-row'
  import { TableCell } from '@tiptap/extension-table-cell'
  import { TableHeader } from '@tiptap/extension-table-header'
  import { CharacterCount } from '@tiptap/extension-character-count'

  import "@hmziqrs/brand-core/prose.css";

  import BubbleMenuContent from "#lib/editor/bubble-menu.svelte";
  import EditorToolbar from "#lib/editor/editor-toolbar.svelte";
  import { ArticleSectionEmbed } from "#lib/editor/extensions/article-section-embed.svelte.ts";
  import { CorrectionNote } from "#lib/editor/extensions/correction-note.svelte.ts";
  import { EmbedBlock } from "#lib/editor/extensions/embed-block.svelte.ts";
  import { FactBox } from "#lib/editor/extensions/fact-box.svelte.ts";
  import { FigureImage } from "#lib/editor/extensions/figure-image.svelte.ts";
  import { ImageDrop } from "#lib/editor/extensions/image-drop.ts";
  import { ImageReorder } from "#lib/editor/extensions/image-reorder.ts";
  import { LinkPreviewCard } from "#lib/editor/extensions/link-preview.svelte.ts";
  import { PullQuote } from "#lib/editor/extensions/pull-quote.svelte.ts";
  import { RelatedArticle } from "#lib/editor/extensions/related-article.svelte.ts";
  import { SlashCommand } from "#lib/editor/extensions/slash-command.ts";
  import { SourceBlock } from "#lib/editor/extensions/source-block.svelte.ts";
  import { TimelineBlock } from "#lib/editor/extensions/timeline-block.svelte.ts";
  import { UpdateNote } from "#lib/editor/extensions/update-note.svelte.ts";
  import FloatingMenuContent from "#lib/editor/floating-menu.svelte";
  import PromptDialog from "#lib/editor/prompt-dialog.svelte";
  import { CleanPaste } from "#lib/editor/utils/clean-paste.ts";
  import { loadDraft, saveDraft } from "#lib/editor/utils/draft-recovery.ts";

  interface UpdatePayload {
    html: string
    json: object
    text: string
  }

  interface Props {
    content?: object | string | null
    placeholder?: string
    editable?: boolean
    draftId?: string
    draftBase?: string | undefined
    onUpdate?: (payload: UpdatePayload) => void
    onAutoSave?: (payload: { json: object }) => void
    onReady?: (editor: Editor) => void
  }

  let {
    content = null,
    placeholder = editor_placeholder(),
    editable = true,
    draftId,
    draftBase,
    onUpdate,
    onAutoSave,
    onReady,
  }: Props = $props()

  let editorEl = $state<HTMLDivElement>()
  let bubbleMenuEl = $state<HTMLDivElement>()
  let floatingMenuEl = $state<HTMLDivElement>()
  let editor = $state<Editor | null>(null)
  let autoSaveTimer = $state<ReturnType<typeof setTimeout> | null>(null)
  let wordCount = $state(0)
  let charCount = $state(0)

  function getExtensions() {
    return [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: false,
        underline: false,
      }),
      BubbleMenu.configure({
        element: bubbleMenuEl,
      }),
      // why: this plugin turns its element visible on window resize and scroll, even before it was ever shown.
      FloatingMenu.configure({
        element: floatingMenuEl,
      }),
      Placeholder.configure({ placeholder }),
      Link.configure({
        autolink: true,
        linkOnPaste: true,
        openOnClick: false,
      }),
      Image.configure({
        allowBase64: false,
        inline: false,
      }),
      Underline,
      Typography,
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Table.configure({ resizable: true }),
      TableRow,
      TableCell,
      TableHeader,
      CharacterCount,
      CleanPaste,
      CorrectionNote,
      EmbedBlock,
      FactBox,
      FigureImage,
      ImageDrop,
      ImageReorder,
      LinkPreviewCard,
      PullQuote,
      RelatedArticle,
      ArticleSectionEmbed,
      SlashCommand,
      SourceBlock,
      TimelineBlock,
      UpdateNote,
    ]
  }

  function updateCounts(e: Editor) {
    wordCount = e.storage.characterCount.words()
    charCount = e.storage.characterCount.characters()
  }

  $effect(() => {
    const el = editorEl
    if (!el || !bubbleMenuEl || !floatingMenuEl) return

    const draft = untrack(() => (draftId ? loadDraft(draftId) : null))
    const restored = draft && draft.base === untrack(() => draftBase) ? draft.json : null
    const instance = new Editor({
      content: restored ?? content ?? undefined,
      editable,
      editorProps: { attributes: { "data-size": "compact", "data-slot": "prose" } },
      element: el,
      extensions: getExtensions(),
      onCreate: ({ editor: e }) => {
        updateCounts(e)
        if (restored) onUpdate?.({ html: e.getHTML(), json: e.getJSON(), text: e.getText() })
      },
      onUpdate: ({ editor: e }) => {
        updateCounts(e)
        onUpdate?.({
          html: e.getHTML(),
          json: e.getJSON(),
          text: e.getText(),
        })

        if (onAutoSave || draftId) {
          if (autoSaveTimer) clearTimeout(autoSaveTimer)
          autoSaveTimer = setTimeout(() => {
            const json = e.getJSON()
            if (draftId) saveDraft(draftId, json, draftBase)
            onAutoSave?.({ json })
          }, 5000)
        }
      },
    })

    editor = instance
    onReady?.(instance)

    return () => {
      if (autoSaveTimer) clearTimeout(autoSaveTimer)
      instance.destroy()
      editor = null
    }
  })
</script>

<div class="border-border bg-background rounded-card overflow-hidden border">
  <EditorToolbar {editor} />

  <div class="relative px-6 py-4">
    <div bind:this={editorEl}></div>
  </div>

  <div class="border-border text-muted-foreground flex items-center gap-4 border-t px-4 py-2 text-xs">
    <span>{editor_word_count({ count: wordCount })}</span>
    <span>{editor_character_count({ count: charCount })}</span>
    {#if wordCount > 0}
      <span>{editor_reading_time({ count: Math.max(1, Math.ceil(wordCount / 200)) })}</span>
    {/if}
  </div>
</div>

<div class="hidden">
  <div bind:this={bubbleMenuEl} style="visibility: hidden; position: absolute;">
    <BubbleMenuContent {editor} />
  </div>
  <div bind:this={floatingMenuEl} style="visibility: hidden; position: absolute;">
    <FloatingMenuContent {editor} />
  </div>
</div>
<PromptDialog />

<style>
  :global(.ProseMirror) {
    min-height: 31rem;
    outline: none;
  }

  :global(.ProseMirror td),
  :global(.ProseMirror th) {
    border: 1px solid var(--border);
    padding: 0.5rem 0.75rem;
  }

  :global(.ProseMirror p.is-editor-empty:first-child::before) {
    content: attr(data-placeholder);
    float: inline-start;
    color: var(--muted-foreground);
    pointer-events: none;
    height: 0;
  }

  :global(.figure-image-nodeview) {
    position: relative;
    padding-inline-start: 2rem;
  }
</style>
