<script lang="ts">
  import { editor_caption_add } from "#lib/paraglide/messages/editor_caption_add.js";
  import { editor_embed_caption } from "#lib/paraglide/messages/editor_embed_caption.js";
  import { editor_embed_frame_title } from "#lib/paraglide/messages/editor_embed_frame_title.js";
  import { editor_embed_view_gist } from "#lib/paraglide/messages/editor_embed_view_gist.js";
  import { editor_source_line } from "#lib/paraglide/messages/editor_source_line.js";
  import InlineEdit from "#lib/editor/nodeviews/inline-edit.svelte";

  interface Props {
    provider: string;
    url: string;
    embedId?: string;
    caption?: string;
    sourceName?: string;
    onUpdateAttrs: (attrs: Record<string, unknown>) => void;
  }

  let { provider, url, caption = "", sourceName = "", onUpdateAttrs }: Props = $props();

  const PROVIDER_DISPLAY: Record<string, string> = {
    facebook: "Facebook",
    "github-gist": "GitHub Gist",
    instagram: "Instagram",
    reddit: "Reddit",
    tiktok: "TikTok",
    twitter: "X / Twitter",
    vimeo: "Vimeo",
    youtube: "YouTube",
  };

  const isGist = $derived(provider === "github-gist");
  const displayProvider = $derived(PROVIDER_DISPLAY[provider] ?? provider);
</script>

<div class="border-border rounded-card my-4 overflow-hidden border" contenteditable="false">
  {#if isGist}
    <div class="gist-embed bg-muted min-h-16 p-4">
      <script src={url}></script>
      <noscript>
        <a href={url} target="_blank" rel="noopener noreferrer" class="text-brand-ink hover:underline">
          {editor_embed_view_gist()}
        </a>
      </noscript>
    </div>
  {:else}
    <div class="bg-muted relative aspect-video w-full">
      <iframe
        src={url}
        class="size-full"
        allowfullscreen
        loading="lazy"
        title={editor_embed_frame_title({ provider: displayProvider })}
      ></iframe>
    </div>
  {/if}

  <div class="flex flex-col gap-1 px-3 py-2 text-center text-sm">
    <InlineEdit
      value={caption}
      empty={editor_caption_add()}
      label={editor_embed_caption()}
      class="text-muted-foreground italic"
      onSave={(value) => onUpdateAttrs({ caption: value })}
    />
    {#if sourceName}
      <p class="text-muted-foreground text-xs">{editor_source_line({ name: sourceName })}</p>
    {/if}
    <p class="text-muted-foreground text-xs">{displayProvider}</p>
  </div>
</div>
