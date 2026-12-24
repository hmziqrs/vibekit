<script lang="ts">
  import { admin_common_actions } from "#lib/paraglide/messages/admin_common_actions.js";
  import { admin_common_all } from "#lib/paraglide/messages/admin_common_all.js";
  import { admin_common_delete } from "#lib/paraglide/messages/admin_common_delete.js";
  import { admin_common_unknown } from "#lib/paraglide/messages/admin_common_unknown.js";
  import { admin_media_audio } from "#lib/paraglide/messages/admin_media_audio.js";
  import { admin_media_delete_body } from "#lib/paraglide/messages/admin_media_delete_body.js";
  import { admin_media_delete_failed } from "#lib/paraglide/messages/admin_media_delete_failed.js";
  import { admin_media_delete_selected } from "#lib/paraglide/messages/admin_media_delete_selected.js";
  import { admin_media_delete_title } from "#lib/paraglide/messages/admin_media_delete_title.js";
  import { admin_media_deselect_all } from "#lib/paraglide/messages/admin_media_deselect_all.js";
  import { admin_media_documents } from "#lib/paraglide/messages/admin_media_documents.js";
  import { admin_media_empty } from "#lib/paraglide/messages/admin_media_empty.js";
  import { admin_media_file } from "#lib/paraglide/messages/admin_media_file.js";
  import { admin_media_grid } from "#lib/paraglide/messages/admin_media_grid.js";
  import { admin_media_images } from "#lib/paraglide/messages/admin_media_images.js";
  import { admin_media_list } from "#lib/paraglide/messages/admin_media_list.js";
  import { admin_media_load_failed } from "#lib/paraglide/messages/admin_media_load_failed.js";
  import { admin_media_modified } from "#lib/paraglide/messages/admin_media_modified.js";
  import { admin_media_prefix_label } from "#lib/paraglide/messages/admin_media_prefix_label.js";
  import { admin_media_prefix_placeholder } from "#lib/paraglide/messages/admin_media_prefix_placeholder.js";
  import { admin_media_select_all } from "#lib/paraglide/messages/admin_media_select_all.js";
  import { admin_media_size } from "#lib/paraglide/messages/admin_media_size.js";
  import { admin_media_subtitle } from "#lib/paraglide/messages/admin_media_subtitle.js";
  import { admin_media_title } from "#lib/paraglide/messages/admin_media_title.js";
  import { admin_media_upload } from "#lib/paraglide/messages/admin_media_upload.js";
  import { admin_media_upload_failed } from "#lib/paraglide/messages/admin_media_upload_failed.js";
  import { admin_media_uploading } from "#lib/paraglide/messages/admin_media_uploading.js";
  import { admin_media_videos } from "#lib/paraglide/messages/admin_media_videos.js";
  import { admin_media_view } from "#lib/paraglide/messages/admin_media_view.js";
  import { admin_reports_type } from "#lib/paraglide/messages/admin_reports_type.js";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import TabStrip from "@hmziqrs/brand-svelte/components/tab-strip.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { Progress } from "@hmziqrs/brand-svelte/ui/progress";
  import { Spinner } from "@hmziqrs/brand-svelte/ui/spinner";
  import FileGeneric from "@lucide/svelte/icons/file";
  import FileAudio from "@lucide/svelte/icons/file-audio";
  import FileText from "@lucide/svelte/icons/file-text";
  import FileVideo from "@lucide/svelte/icons/file-video";
  import ImageIcon from "@lucide/svelte/icons/image";
  import { createQuery } from "@tanstack/svelte-query";

  import { formatDate, formatNumber } from "#lib/i18n.svelte.ts";
  import { cn } from "#lib/utils.ts";
  import { attempt, confirmed, getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import { uploadMedia } from "#src/routes/(admin)/_admin/media-upload.ts";
  import { param, setQuery } from "#src/routes/(admin)/_admin/query.ts";

  interface MediaItem {
    contentType?: string;
    key: string;
    lastModified: string;
    size: number;
  }

  type Row = MediaItem & { id: string };

  let selected = $state(new Set<string>());
  let fileInput = $state<HTMLInputElement | null>(null);
  let uploading = $state(false);
  let progress = $state(0);
  let fileName = $state("");
  let uploadError = $state("");
  let deleteKeys = $state<string[]>([]);
  let showDelete = $state(false);

  const typeFilter = $derived(param("type"));
  const prefixFilter = $derived(param("prefix"));
  const viewMode = $derived(param("view", "grid"));

  const mediaQuery = createQuery(() => {
    const params = new URLSearchParams({ limit: "100" });
    if (typeFilter) params.set("type", typeFilter);
    if (prefixFilter) params.set("prefix", prefixFilter);
    return {
      queryFn: () => getJson<{ items: MediaItem[] }>(`/api/admin/media?${params}`, admin_media_load_failed()),
      queryKey: ["admin", "media", typeFilter, prefixFilter],
    };
  });

  const rows = $derived<Row[]>((mediaQuery.data?.items ?? []).map((item) => ({ ...item, id: item.key })));
  const allSelected = $derived(rows.length > 0 && selected.size === rows.length);

  async function uploadAll(files: File[]) {
    for (const file of files) {
      fileName = file.name;
      progress = 0;
      await uploadMedia(file, admin_media_upload_failed({ name: file.name }), (percent) => (progress = percent));
    }
  }

  async function handleFiles(event: Event & { currentTarget: HTMLInputElement }) {
    const files = [...(event.currentTarget.files ?? [])];
    event.currentTarget.value = "";
    if (files.length === 0) return;
    uploading = true;
    uploadError = await attempt(() => uploadAll(files));
    uploading = false;
    await mediaQuery.refetch();
  }

  function remove() {
    return confirmed(async () => {
      await send("/api/admin/media/bulk-delete", "POST", admin_media_delete_failed(), { keys: deleteKeys });
      selected = new Set();
      await mediaQuery.refetch();
    });
  }

  function askDelete(keys: string[]) {
    deleteKeys = keys;
    showDelete = true;
  }

  function toggle(key: string) {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    selected = next;
  }

  function formatSize(bytes: number) {
    if (bytes < 1024) return formatNumber(bytes, { style: "unit", unit: "byte" });
    if (bytes < 1024 * 1024) return formatNumber(bytes / 1024, { style: "unit", unit: "kilobyte", maximumFractionDigits: 1 });
    return formatNumber(bytes / (1024 * 1024), { style: "unit", unit: "megabyte", maximumFractionDigits: 1 });
  }

  function iconFor(contentType = "") {
    if (contentType.startsWith("image/")) return ImageIcon;
    if (contentType.startsWith("video/")) return FileVideo;
    if (contentType.startsWith("audio/")) return FileAudio;
    return contentType.includes("pdf") ? FileText : FileGeneric;
  }

  const baseName = (key: string) => key.split("/").pop() ?? key;

  const types = $derived([
    { value: "all", label: admin_common_all() },
    { value: "image", label: admin_media_images() },
    { value: "video", label: admin_media_videos() },
    { value: "audio", label: admin_media_audio() },
    { value: "document", label: admin_media_documents() },
  ]);

  const views = $derived([
    { value: "grid", label: admin_media_grid() },
    { value: "list", label: admin_media_list() },
  ]);

  const columns = $derived([
    { key: "file", label: admin_media_file() },
    { key: "type", label: admin_reports_type() },
    { key: "size", label: admin_media_size(), end: true },
    { key: "modified", label: admin_media_modified(), end: true },
    { key: "actions", label: admin_common_actions(), end: true },
  ]);
</script>

<ConfirmAction
  bind:open={showDelete}
  title={admin_media_delete_title()}
  description={admin_media_delete_body({ count: deleteKeys.length })}
  confirmLabel={admin_common_delete()}
  onConfirm={remove}
/>

{#snippet cell(item: Row, key: string)}
  {#if key === "file"}
    {const Icon = $derived(iconFor(item.contentType))}
    <span class="flex items-center gap-2">
      <Icon class="size-4" aria-hidden="true" />
      <bdi class="max-w-48 truncate">{baseName(item.key)}</bdi>
    </span>
  {:else if key === "type"}
    <span class="text-muted-foreground">{item.contentType ?? admin_common_unknown()}</span>
  {:else if key === "size"}
    {formatSize(item.size)}
  {:else if key === "modified"}
    <span class="text-muted-foreground">{formatDate(item.lastModified)}</span>
  {:else}
    <Button variant="destructive" size="xs" onclick={() => askDelete([item.key])}>{admin_common_delete()}</Button>
  {/if}
{/snippet}

{#snippet headerActions()}
  <TabStrip
    driver="pressed"
    label={admin_media_view()}
    items={views}
    value={viewMode}
    onvaluechange={(value: string) => setQuery({ view: value === "grid" ? "" : value })}
  />
  <Button disabled={uploading} onclick={() => fileInput?.click()}>
    {uploading ? `${progress}%` : admin_media_upload()}
  </Button>
  <input
    bind:this={fileInput}
    type="file"
    class="hidden"
    multiple
    accept="image/*,video/*,audio/*,.pdf"
    aria-label={admin_media_upload()}
    onchange={handleFiles}
  />
{/snippet}

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_media_title()} description={admin_media_subtitle()} actions={headerActions} />
    {#if uploading}
      <div class="flex flex-col gap-2">
        <p class="text-muted-foreground truncate text-sm">{admin_media_uploading({ name: fileName })}</p>
        <Progress value={progress} aria-label={admin_media_uploading({ name: fileName })} />
      </div>
    {/if}
    {#if uploadError}
      <Notice tone="destructive" title={uploadError} />
    {/if}
    <div class="flex flex-wrap items-center gap-3">
      <TabStrip
        driver="pressed"
        label={admin_reports_type()}
        items={types}
        value={typeFilter || "all"}
        onvaluechange={(value: string) => setQuery({ type: value === "all" ? "" : value })}
      />
      <Input
        class="w-48"
        placeholder={admin_media_prefix_placeholder()}
        aria-label={admin_media_prefix_label()}
        value={prefixFilter}
        onchange={(event: Event & { currentTarget: HTMLInputElement }) => setQuery({ prefix: event.currentTarget.value })}
      />
      {#if selected.size > 0}
        <Button variant="destructive" size="sm" onclick={() => askDelete([...selected])}>
          {admin_media_delete_selected({ count: selected.size })}
        </Button>
      {/if}
      {#if rows.length > 0}
        <Button
          variant="ghost"
          size="sm"
          class="ms-auto"
          onclick={() => (selected = new Set(allSelected ? [] : rows.map((row) => row.key)))}
        >
          {allSelected ? admin_media_deselect_all() : admin_media_select_all()}
        </Button>
      {/if}
    </div>
    {#if mediaQuery.isPending}
      <div class="flex justify-center py-12"><Spinner /></div>
    {:else if mediaQuery.isError}
      <ErrorState size="section" title={admin_media_load_failed()} retry onRetry={() => void mediaQuery.refetch()} />
    {:else if rows.length === 0}
      <EmptyState title={admin_media_empty()} />
    {:else if viewMode === "list"}
      <ListTable {columns} {cell} {rows} {selected} onSelected={(next) => (selected = next)} emptyText={admin_media_empty()} />
    {:else}
      <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {#each rows as item (item.key)}
          {const Icon = $derived(iconFor(item.contentType))}
          <li>
            <button
              type="button"
              aria-pressed={selected.has(item.key)}
              class={cn(
                "border-border rounded-card focus-visible:ring-ring/50 block w-full overflow-hidden border text-start outline-none focus-visible:ring-3",
                selected.has(item.key) && "border-brand ring-brand ring-1",
              )}
              onclick={() => toggle(item.key)}
            >
              <span class="bg-muted flex aspect-square items-center justify-center">
                {#if item.contentType?.startsWith("image/")}
                  <img src="/cdn/blog/{item.key}" alt={item.key} class="size-full object-cover" loading="lazy" />
                {:else}
                  <Icon class="text-muted-foreground size-8" aria-hidden="true" />
                {/if}
              </span>
              <span class="block p-2 text-xs">
                <bdi class="block truncate">{baseName(item.key)}</bdi>
                <span class="text-muted-foreground block">{formatSize(item.size)}</span>
              </span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</AppPage>
