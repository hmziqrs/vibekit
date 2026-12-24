<script lang="ts">
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Dialog from "@hmziqrs/brand-svelte/ui/dialog";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import * as ToggleGroup from "@hmziqrs/brand-svelte/ui/toggle-group";
  import FileText from "@lucide/svelte/icons/file-text";
  import LayoutGrid from "@lucide/svelte/icons/layout-grid";
  import List from "@lucide/svelte/icons/list";
  import Music from "@lucide/svelte/icons/music";
  import ImageIcon from "@lucide/svelte/icons/image";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import Upload from "@lucide/svelte/icons/upload";
  import type { Editor } from "@tiptap/core";

  import { media_close_preview } from "#lib/paraglide/messages/media_close_preview.js";
  import { media_delete } from "#lib/paraglide/messages/media_delete.js";
  import { media_delete_description } from "#lib/paraglide/messages/media_delete_description.js";
  import { media_delete_failed } from "#lib/paraglide/messages/media_delete_failed.js";
  import { media_delete_title } from "#lib/paraglide/messages/media_delete_title.js";
  import { media_empty } from "#lib/paraglide/messages/media_empty.js";
  import { media_filter_all } from "#lib/paraglide/messages/media_filter_all.js";
  import { media_filter_audio } from "#lib/paraglide/messages/media_filter_audio.js";
  import { media_filter_document } from "#lib/paraglide/messages/media_filter_document.js";
  import { media_filter_image } from "#lib/paraglide/messages/media_filter_image.js";
  import { media_filter_label } from "#lib/paraglide/messages/media_filter_label.js";
  import { media_filter_video } from "#lib/paraglide/messages/media_filter_video.js";
  import { media_insert } from "#lib/paraglide/messages/media_insert.js";
  import { media_insert_editor } from "#lib/paraglide/messages/media_insert_editor.js";
  import { media_load_failed } from "#lib/paraglide/messages/media_load_failed.js";
  import { media_load_more } from "#lib/paraglide/messages/media_load_more.js";
  import { media_loading_more } from "#lib/paraglide/messages/media_loading_more.js";
  import { media_no_match } from "#lib/paraglide/messages/media_no_match.js";
  import { media_preview_named } from "#lib/paraglide/messages/media_preview_named.js";
  import { media_preview_unavailable } from "#lib/paraglide/messages/media_preview_unavailable.js";
  import { media_search_label } from "#lib/paraglide/messages/media_search_label.js";
  import { media_search_placeholder } from "#lib/paraglide/messages/media_search_placeholder.js";
  import { media_title } from "#lib/paraglide/messages/media_title.js";
  import { media_upload } from "#lib/paraglide/messages/media_upload.js";
  import { media_upload_failed } from "#lib/paraglide/messages/media_upload_failed.js";
  import { media_uploading } from "#lib/paraglide/messages/media_uploading.js";
  import { media_view_grid } from "#lib/paraglide/messages/media_view_grid.js";
  import { media_view_list } from "#lib/paraglide/messages/media_view_list.js";

  interface MediaItem {
    contentType?: string
    key: string
    lastModified?: string
    size: number
  }

  interface Props {
    editor?: Editor | null
    onClose: () => void
  }

  let { editor, onClose }: Props = $props()

  let items = $state<MediaItem[]>([])
  let viewMode = $state<'grid' | 'list'>('grid')
  let searchQuery = $state('')
  let fileTypeFilter = $state<'all' | 'image' | 'video' | 'audio' | 'document'>('all')
  let nextCursor = $state<string | undefined>(undefined)
  let hasMore = $state(false)
  let loading = $state(true)
  let loadingMore = $state(false)
  let loadError = $state('')
  let uploading = $state(false)
  let uploadError = $state('')
  let previewItem = $state<MediaItem | null>(null)
  let deleteTarget = $state<MediaItem | null>(null)
  let showDeleteDialog = $state(false)

  function formatSize(bytes: number) {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  function fileIcon(contentType?: string) {
    if (!contentType) return FileText
    if (contentType.startsWith('image/')) return ImageIcon
    if (contentType.startsWith('video/')) return FileText
    if (contentType.startsWith('audio/')) return Music
    return FileText
  }

  const filteredItems = $derived.by(() => {
    let result = items
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      result = result.filter((i) => i.key.toLowerCase().includes(q))
    }
    if (fileTypeFilter === "all") return result;
    return result.filter((i) => kindOf(i.contentType) === fileTypeFilter);
  });

  function kindOf(contentType = "") {
    const prefix = contentType.split("/")[0];
    return prefix === "image" || prefix === "video" || prefix === "audio" ? prefix : "document";
  }

  async function fetchMedia(append = false) {
    if (append) {
      loadingMore = true
    } else {
      loading = true
    }
    loadError = ''
    try {
      const params = new URLSearchParams()
      params.set('limit', '24')
      if (append && nextCursor) params.set('cursor', nextCursor)
      const res = await fetch(`/api/blog/media?${params}`)
      if (!res.ok) throw new Error('Failed to fetch')
      const data = (await res.json()) as { items: MediaItem[]; nextCursor?: string; truncated?: boolean }
      if (append) {
        items = [...items, ...data.items]
      } else {
        ({ items } = data)
      }
      ({ nextCursor } = data)
      hasMore = data.truncated ?? false
    } catch {
      loadError = media_load_failed()
    } finally {
      loading = false
      loadingMore = false
    }
  }

  async function handleUpload(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return

    uploading = true
    uploadError = ''
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch('/api/blog/upload', { body: formData, method: 'POST' })
      if (!res.ok) throw new Error('Upload failed')
      const { key } = (await res.json()) as { key: string; url: string }
      items = [{ contentType: file.type, key, lastModified: new Date().toISOString(), size: file.size }, ...items]
    } catch {
      uploadError = media_upload_failed()
    } finally {
      uploading = false
      input.value = ''
    }
  }

  async function confirmDelete() {
    const target = deleteTarget
    if (!target) return undefined
    const res = await fetch(`/api/blog/media/${encodeURIComponent(target.key)}`, { method: 'DELETE' })
    if (!res.ok) return { message: media_delete_failed() }
    items = items.filter((i) => i.key !== target.key)
    if (previewItem?.key === target.key) previewItem = null
    return undefined
  }

  function askDelete(item: MediaItem) {
    deleteTarget = item
    showDeleteDialog = true
  }

  function insertImage(key: string) {
    if (!editor) return
    editor.chain().focus().setFigureImage({ caption: '', src: `/cdn/blog/${key}` }).run()
    onClose()
  }

  fetchMedia()

  const filters = [
    { label: media_filter_all, value: "all" },
    { label: media_filter_image, value: "image" },
    { label: media_filter_video, value: "video" },
    { label: media_filter_audio, value: "audio" },
    { label: media_filter_document, value: "document" },
  ] as const;
  const SKELETONS = [0, 1, 2, 3, 4, 5, 6, 7];

  function setFilter(value: string) {
    fileTypeFilter = filters.find((filter) => filter.value === value)?.value ?? fileTypeFilter;
  }

  function setView(value: string) {
    if (value === "grid" || value === "list") viewMode = value;
  }
</script>

<ConfirmAction
  bind:open={showDeleteDialog}
  title={media_delete_title()}
  description={media_delete_description()}
  confirmLabel={media_delete()}
  onConfirm={confirmDelete}
/>

{#snippet thumb(item: MediaItem, iconClass: string)}
  {#if item.contentType?.startsWith("image/")}
    <img src={`/cdn/blog/${item.key}`} alt={item.key} class="size-full object-cover" loading="lazy" />
  {:else}
    {const Icon = $derived(fileIcon(item.contentType))}
    <span class="flex size-full items-center justify-center"><Icon class="lucide {iconClass}" /></span>
  {/if}
{/snippet}

<Dialog.Root open onOpenChange={(next) => !next && onClose()}>
  <Dialog.Content class="max-h-[90dvh] overflow-y-auto sm:max-w-4xl">
    <Dialog.Header>
      <Dialog.Title>{media_title()}</Dialog.Title>
    </Dialog.Header>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <ToggleGroup.Root
        type="single"
        value={fileTypeFilter}
        onValueChange={setFilter}
        aria-label={media_filter_label()}
      >
        {#each filters as filter (filter.value)}
          <ToggleGroup.Item value={filter.value}>{filter.label()}</ToggleGroup.Item>
        {/each}
      </ToggleGroup.Root>
      <div class="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          class="w-48"
          placeholder={media_search_placeholder()}
          aria-label={media_search_label()}
          bind:value={searchQuery}
        />
        <ToggleGroup.Root type="single" value={viewMode} onValueChange={setView}>
          <ToggleGroup.Item value="grid" aria-label={media_view_grid()}><LayoutGrid class="lucide" /></ToggleGroup.Item>
          <ToggleGroup.Item value="list" aria-label={media_view_list()}><List class="lucide" /></ToggleGroup.Item>
        </ToggleGroup.Root>
        <label
          class="inline-flex cursor-pointer items-center gap-2 rounded-button border px-3 py-2 text-sm font-medium hover:bg-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
        >
          <Upload class="lucide size-4" aria-hidden="true" />
          {uploading ? media_uploading() : media_upload()}
          <input
            type="file"
            accept="image/*,video/*,audio/*"
            class="sr-only"
            onchange={handleUpload}
            disabled={uploading}
          />
        </label>
      </div>
    </div>

    {#if uploadError}
      <p class="text-sm text-destructive" role="alert">{uploadError}</p>
    {/if}

    {#if previewItem}
      <section class="flex flex-col gap-3 rounded-card border p-4" aria-label={media_preview_named({ name: previewItem.key })}>
        <p class="truncate text-sm font-medium" dir="ltr">{previewItem.key}</p>
        {#if previewItem.contentType?.startsWith("image/")}
          <img src={`/cdn/blog/${previewItem.key}`} alt={previewItem.key} class="max-h-64 w-full object-contain" />
        {:else}
          <p class="py-6 text-center text-sm text-muted-foreground">{media_preview_unavailable()}</p>
        {/if}
        <p class="text-sm text-muted-foreground" dir="ltr">
          {formatSize(previewItem.size)}
          {previewItem.contentType ? `· ${previewItem.contentType}` : ""}
        </p>
        <div class="flex flex-wrap gap-2">
          {#if editor}
            <Button size="sm" onclick={() => previewItem && insertImage(previewItem.key)}>{media_insert_editor()}</Button>
          {/if}
          <Button size="sm" variant="destructive" onclick={() => previewItem && askDelete(previewItem)}>
            {media_delete()}
          </Button>
          <Button size="sm" variant="outline" onclick={() => (previewItem = null)}>{media_close_preview()}</Button>
        </div>
      </section>
    {/if}

    {#if loading}
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {#each SKELETONS as slot (slot)}
          <Skeleton class="aspect-square" />
        {/each}
      </div>
    {:else if loadError}
      <p class="py-8 text-center text-sm text-destructive" role="alert">{loadError}</p>
    {:else if filteredItems.length === 0}
      <p class="py-8 text-center text-sm text-muted-foreground">
        {items.length === 0 ? media_empty() : media_no_match()}
      </p>
    {:else}
      <ul
        class={viewMode === "grid"
          ? "grid max-h-96 grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-4"
          : "flex max-h-96 flex-col gap-1 overflow-y-auto"}
      >
        {#each filteredItems as item (item.key)}
          <li class="flex gap-2 rounded-card border p-2 {viewMode === 'grid' ? 'flex-col' : 'items-center'}">
            <button
              type="button"
              onclick={() => (previewItem = item)}
              class="overflow-hidden rounded-card-inner bg-muted {viewMode === 'grid' ? 'aspect-square w-full' : 'size-12 shrink-0'}"
              aria-label={media_preview_named({ name: item.key })}
            >
              {@render thumb(item, "size-6 text-muted-foreground")}
            </button>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm" dir="ltr">{item.key}</p>
              <p class="text-xs text-muted-foreground" dir="ltr">{formatSize(item.size)}</p>
            </div>
            <div class="flex items-center justify-end gap-1">
              {#if editor}
                <Button size="sm" variant="ghost" onclick={() => insertImage(item.key)}>{media_insert()}</Button>
              {/if}
              <Button size="icon-sm" variant="ghost" aria-label={media_delete()} onclick={() => askDelete(item)}>
                <Trash2 class="lucide" />
              </Button>
            </div>
          </li>
        {/each}
      </ul>
    {/if}

    {#if hasMore}
      <Button variant="outline" disabled={loadingMore} onclick={() => fetchMedia(true)}>
        {loadingMore ? media_loading_more() : media_load_more()}
      </Button>
    {/if}
  </Dialog.Content>
</Dialog.Root>
