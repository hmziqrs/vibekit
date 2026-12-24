<script lang="ts">
  import { editor_caption_add } from "#lib/paraglide/messages/editor_caption_add.js";
  import { editor_image_caption } from "#lib/paraglide/messages/editor_image_caption.js";
  import { editor_image_credit } from "#lib/paraglide/messages/editor_image_credit.js";
  import { editor_image_credit_add } from "#lib/paraglide/messages/editor_image_credit_add.js";
  import { editor_image_credit_input } from "#lib/paraglide/messages/editor_image_credit_input.js";
  import { editor_image_credit_label } from "#lib/paraglide/messages/editor_image_credit_label.js";
  import { editor_image_drag } from "#lib/paraglide/messages/editor_image_drag.js";
  import { editor_image_failed } from "#lib/paraglide/messages/editor_image_failed.js";
  import { editor_image_uploading } from "#lib/paraglide/messages/editor_image_uploading.js";
  import { Progress } from "@hmziqrs/brand-svelte/ui/progress";
  import GripVertical from "@lucide/svelte/icons/grip-vertical";

  import InlineEdit from "#lib/editor/nodeviews/inline-edit.svelte";
  import { cn } from "#lib/utils.ts";

  interface Props {
    src: string;
    alt?: string;
    caption?: string;
    credit?: string;
    sourceUrl?: string;
    uploadState?: string;
    uploadProgress?: number;
    getNodePos: () => number | undefined;
    onUpdateAttrs: (attrs: Record<string, unknown>) => void;
  }

  let {
    src,
    alt = "",
    caption = "",
    credit = "",
    sourceUrl = "",
    uploadState = "none",
    uploadProgress = 0,
    getNodePos,
    onUpdateAttrs,
  }: Props = $props();

  const isUploading = $derived(uploadState === "uploading");
  const hasError = $derived(uploadState === "error");

  const DRAG_MIME = "application/x-figure-image-pos";

  function handleDragStart(event: DragEvent) {
    const pos = getNodePos();
    if (pos === undefined || !event.dataTransfer) return;
    event.dataTransfer.setData(DRAG_MIME, String(pos));
    event.dataTransfer.effectAllowed = "move";
  }
</script>

<figure class="figure-image-wrapper group/figure relative my-4" contenteditable="false">
  {#if !isUploading && !hasError}
    <button
      type="button"
      class="text-muted-foreground hover:bg-muted rounded-control absolute -start-8 top-2 cursor-grab p-1 opacity-0 group-hover/figure:opacity-100 focus-visible:opacity-100"
      draggable="true"
      title={editor_image_drag()}
      aria-label={editor_image_drag()}
      ondragstart={handleDragStart}
    >
      <GripVertical class="size-4" aria-hidden="true" />
    </button>
  {/if}

  <img {src} {alt} class={cn("rounded-card w-full", (isUploading || hasError) && "opacity-50")} loading="lazy" />

  {#if isUploading}
    <div class="absolute inset-0 flex items-center justify-center">
      <div class="flex w-3/4 flex-col gap-1">
        <Progress value={uploadProgress} aria-label={editor_image_uploading()} />
        <p class="text-muted-foreground text-center text-xs">{editor_image_uploading()}</p>
      </div>
    </div>
  {/if}

  {#if hasError}
    <div class="absolute inset-0 flex items-center justify-center">
      <p class="bg-background text-destructive rounded-card px-4 py-2 text-xs">{editor_image_failed()}</p>
    </div>
  {/if}

  {#if !isUploading}
    <div class="text-muted-foreground mt-2 flex flex-col gap-1 text-center text-sm">
      <InlineEdit
        value={caption}
        empty={editor_caption_add()}
        label={editor_image_caption()}
        class="italic"
        onSave={(value) => onUpdateAttrs({ caption: value })}
      />
      {#if credit && sourceUrl}
        <p class="text-xs">
          {editor_image_credit_label()}
          <a href={sourceUrl} target="_blank" rel="noopener noreferrer" class="text-brand-ink hover:underline">{credit}</a>
        </p>
      {:else}
        <InlineEdit
          value={credit}
          display={editor_image_credit({ name: credit })}
          empty={editor_image_credit_add()}
          label={editor_image_credit_input()}
          class="text-xs"
          onSave={(value) => onUpdateAttrs({ credit: value })}
        />
      {/if}
    </div>
  {/if}
</figure>
