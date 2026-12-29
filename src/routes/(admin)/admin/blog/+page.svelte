<script lang="ts">
  import { admin_common_actions } from "#lib/paraglide/messages/admin_common_actions.js";
  import { admin_common_all } from "#lib/paraglide/messages/admin_common_all.js";
  import { admin_common_confirm } from "#lib/paraglide/messages/admin_common_confirm.js";
  import { admin_common_created } from "#lib/paraglide/messages/admin_common_created.js";
  import { admin_common_delete } from "#lib/paraglide/messages/admin_common_delete.js";
  import { admin_common_edit } from "#lib/paraglide/messages/admin_common_edit.js";
  import { admin_common_slug } from "#lib/paraglide/messages/admin_common_slug.js";
  import { admin_common_status } from "#lib/paraglide/messages/admin_common_status.js";
  import { admin_common_title } from "#lib/paraglide/messages/admin_common_title.js";
  import { admin_posts_archive } from "#lib/paraglide/messages/admin_posts_archive.js";
  import { admin_posts_archived } from "#lib/paraglide/messages/admin_posts_archived.js";
  import { admin_posts_bulk_archive_body } from "#lib/paraglide/messages/admin_posts_bulk_archive_body.js";
  import { admin_posts_bulk_archive_title } from "#lib/paraglide/messages/admin_posts_bulk_archive_title.js";
  import { admin_posts_bulk_delete_body } from "#lib/paraglide/messages/admin_posts_bulk_delete_body.js";
  import { admin_posts_bulk_delete_title } from "#lib/paraglide/messages/admin_posts_bulk_delete_title.js";
  import { admin_posts_bulk_failed } from "#lib/paraglide/messages/admin_posts_bulk_failed.js";
  import { admin_posts_delete_body } from "#lib/paraglide/messages/admin_posts_delete_body.js";
  import { admin_posts_delete_failed } from "#lib/paraglide/messages/admin_posts_delete_failed.js";
  import { admin_posts_delete_title } from "#lib/paraglide/messages/admin_posts_delete_title.js";
  import { admin_posts_draft } from "#lib/paraglide/messages/admin_posts_draft.js";
  import { admin_posts_empty } from "#lib/paraglide/messages/admin_posts_empty.js";
  import { admin_posts_empty_trash } from "#lib/paraglide/messages/admin_posts_empty_trash.js";
  import { admin_posts_load_failed } from "#lib/paraglide/messages/admin_posts_load_failed.js";
  import { admin_posts_new } from "#lib/paraglide/messages/admin_posts_new.js";
  import { admin_posts_published } from "#lib/paraglide/messages/admin_posts_published.js";
  import { admin_posts_restore } from "#lib/paraglide/messages/admin_posts_restore.js";
  import { admin_posts_restore_failed } from "#lib/paraglide/messages/admin_posts_restore_failed.js";
  import { admin_posts_scheduled } from "#lib/paraglide/messages/admin_posts_scheduled.js";
  import { admin_posts_search } from "#lib/paraglide/messages/admin_posts_search.js";
  import { admin_posts_sections } from "#lib/paraglide/messages/admin_posts_sections.js";
  import { admin_posts_series } from "#lib/paraglide/messages/admin_posts_series.js";
  import { admin_posts_sort_label } from "#lib/paraglide/messages/admin_posts_sort_label.js";
  import { admin_posts_sort_newest } from "#lib/paraglide/messages/admin_posts_sort_newest.js";
  import { admin_posts_sort_oldest } from "#lib/paraglide/messages/admin_posts_sort_oldest.js";
  import { admin_posts_sort_published } from "#lib/paraglide/messages/admin_posts_sort_published.js";
  import { admin_posts_sort_title_asc } from "#lib/paraglide/messages/admin_posts_sort_title_asc.js";
  import { admin_posts_sort_title_desc } from "#lib/paraglide/messages/admin_posts_sort_title_desc.js";
  import { admin_posts_title } from "#lib/paraglide/messages/admin_posts_title.js";
  import { admin_posts_trash } from "#lib/paraglide/messages/admin_posts_trash.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import BulkActionBar from "@hmziqrs/brand-svelte/blocks/app/collection/bulk-action-bar.svelte";
  import CollectionToolbar from "@hmziqrs/brand-svelte/blocks/app/collection/collection-toolbar.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import TablePagination from "@hmziqrs/brand-svelte/blocks/app/table/table-pagination.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import TabStrip from "@hmziqrs/brand-svelte/components/tab-strip.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { createQuery } from "@tanstack/svelte-query";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { attempt, confirmed, getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import { pageParam, param, setQuery, sortParam, toggleSort } from "#src/routes/(admin)/_admin/query.ts";
  import SelectField from "#src/routes/(admin)/_admin/select-field.svelte";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";

  interface PostRow {
    createdAt: string;
    id: string;
    publishedAt: string | null;
    scheduledAt: string | null;
    slug: string;
    status: string;
    title: string;
  }

  const PAGE_SIZE = 20;

  let selected = $state(new Set<string>());
  let deleteTarget = $state<PostRow | null>(null);
  let bulkAction = $state<"delete" | "archive">("delete");
  let showDelete = $state(false);
  let showBulk = $state(false);
  let mutationError = $state("");

  const statusFilter = $derived(param("status", "all"));
  const search = $derived(param("q"));
  const pageNum = $derived(pageParam());
  const sort = $derived(sortParam("createdAt:desc"));
  const sortValue = $derived(`${sort.key}:${sort.dir}`);

  const postsQuery = createQuery(() => {
    const params = new URLSearchParams({ page: String(pageNum), sort: sortValue });
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (search) params.set("q", search);
    return {
      queryFn: () => getJson<{ posts: PostRow[]; total: number }>(`/api/blog?${params}`, admin_posts_load_failed()),
      queryKey: ["admin", "posts", { page: pageNum, q: search, sort: sortValue, status: statusFilter }],
      retry: 1,
    };
  });

  function filterTo(patch: Record<string, string | number>) {
    selected = new Set();
    setQuery(patch);
  }

  function deletePost() {
    return confirmed(async () => {
      await send(`/api/blog/${deleteTarget?.id}`, "DELETE", admin_posts_delete_failed());
      await postsQuery.refetch();
    });
  }

  async function restorePost(id: string) {
    mutationError = await attempt(async () => {
      await send(`/api/blog/${id}/restore`, "POST", admin_posts_restore_failed());
      await postsQuery.refetch();
    });
  }

  function runBulk() {
    return confirmed(async () => {
      await send(`/api/blog/bulk-${bulkAction}`, "POST", admin_posts_bulk_failed(), { ids: [...selected] });
      selected = new Set();
      await postsQuery.refetch();
    });
  }

  function askBulk(action: "delete" | "archive") {
    bulkAction = action;
    showBulk = true;
  }

  function shortDate(value: string | null): string {
    return value ? formatDate(value, { day: "numeric", month: "short", year: "numeric" }) : "—";
  }

  const columns = $derived([
    { key: "title", label: admin_common_title(), sortable: true },
    { key: "slug", label: admin_common_slug(), sortable: true },
    { key: "status", label: admin_common_status(), sortable: true },
    { key: "publishedAt", label: admin_posts_published(), sortable: true },
    { key: "createdAt", label: admin_common_created(), sortable: true },
    { key: "actions", label: admin_common_actions(), end: true },
  ]);

  const tabs = $derived([
    { value: "all", label: admin_common_all() },
    { value: "draft", label: admin_posts_draft() },
    { value: "scheduled", label: admin_posts_scheduled() },
    { value: "published", label: admin_posts_published() },
    { value: "archived", label: admin_posts_archived() },
    { value: "trash", label: admin_posts_trash() },
  ]);

  const sortOptions = $derived([
    { value: "createdAt:desc", label: admin_posts_sort_newest() },
    { value: "createdAt:asc", label: admin_posts_sort_oldest() },
    { value: "title:asc", label: admin_posts_sort_title_asc() },
    { value: "title:desc", label: admin_posts_sort_title_desc() },
    { value: "publishedAt:desc", label: admin_posts_sort_published() },
    { value: "status:asc", label: admin_common_status() },
  ]);
</script>

<ConfirmAction
  bind:open={showDelete}
  title={admin_posts_delete_title()}
  description={admin_posts_delete_body()}
  confirmLabel={admin_common_delete()}
  onConfirm={deletePost}
/>
<ConfirmAction
  bind:open={showBulk}
  title={bulkAction === "delete" ? admin_posts_bulk_delete_title() : admin_posts_bulk_archive_title()}
  description={bulkAction === "delete"
    ? admin_posts_bulk_delete_body({ count: selected.size })
    : admin_posts_bulk_archive_body({ count: selected.size })}
  confirmLabel={admin_common_confirm()}
  onConfirm={runBulk}
/>

{#snippet cell(row: PostRow, key: string)}
  {#if key === "title"}
    <span class="block max-w-64 truncate font-medium">{row.title}</span>
  {:else if key === "slug"}
    <bdi class="text-muted-foreground">{`/blog/${row.slug}`}</bdi>
  {:else if key === "status"}
    <StatusTag status={statusFilter === "trash" ? "deleted" : row.status} />
  {:else if key === "publishedAt"}
    <span class="text-muted-foreground">
      {shortDate(row.status === "scheduled" && row.scheduledAt ? row.scheduledAt : row.publishedAt)}
    </span>
  {:else if key === "createdAt"}
    <span class="text-muted-foreground">{shortDate(row.createdAt)}</span>
  {:else}
    <div class="flex justify-end gap-2">
      {#if statusFilter === "trash"}
        <Button variant="outline" size="xs" onclick={() => restorePost(row.id)}>{admin_posts_restore()}</Button>
      {:else}
        <Button variant="outline" size="xs" href={localizeHref(`/admin/blog/${row.id}/edit`)}>{admin_common_edit()}</Button>
        <Button
          variant="destructive"
          size="xs"
          onclick={() => {
            deleteTarget = row;
            showDelete = true;
          }}
        >
          {admin_common_delete()}
        </Button>
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet headerActions()}
  <Button variant="outline" href={localizeHref("/admin/blog/sections")}>{admin_posts_sections()}</Button>
  <Button variant="outline" href={localizeHref("/admin/blog/series")}>{admin_posts_series()}</Button>
  <Button href={localizeHref("/admin/blog/new")}>{admin_posts_new()}</Button>
{/snippet}

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_posts_title()} actions={headerActions} />
    <TabStrip
      driver="pressed"
      label={admin_common_status()}
      items={tabs}
      value={statusFilter}
      onvaluechange={(value: string) => filterTo({ status: value === "all" ? "" : value, page: "" })}
    />
    {#snippet sortControl()}
      <SelectField
        label={admin_posts_sort_label()}
        hideLabel
        value={sortValue}
        options={sortOptions}
        onChange={(value) => setQuery({ sort: value, page: "" })}
      />
    {/snippet}
    <CollectionToolbar
      search={{
        value: search,
        label: admin_posts_search(),
        placeholder: admin_posts_search(),
        onChange: (value: string) => filterTo({ q: value, page: "" }),
      }}
      sort={sortControl}
    />
    {#if selected.size > 0}
      <BulkActionBar count={selected.size} onClear={() => (selected = new Set())}>
        {#snippet actions()}
          <Button variant="destructive" size="sm" onclick={() => askBulk("delete")}>{admin_common_delete()}</Button>
          <Button variant="outline" size="sm" onclick={() => askBulk("archive")}>{admin_posts_archive()}</Button>
        {/snippet}
      </BulkActionBar>
    {/if}
    {#if mutationError}
      <Notice tone="destructive" title={mutationError} />
    {/if}
    <ListTable
      {columns}
      {cell}
      {sort}
      {selected}
      onSelected={(next) => (selected = next)}
      onSort={(key) => toggleSort(key, sort)}
      rows={postsQuery.data?.posts ?? []}
      status={postsQuery.status}
      errorTitle={admin_posts_load_failed()}
      onRetry={() => postsQuery.refetch()}
      emptyText={statusFilter === "trash" ? admin_posts_empty_trash() : admin_posts_empty()}
    />
    {#if postsQuery.data && postsQuery.data.total > PAGE_SIZE}
      <TablePagination
        page={pageNum}
        pageSize={PAGE_SIZE}
        total={postsQuery.data.total}
        onPage={(next: number) => filterTo({ page: next })}
      />
    {/if}
  </div>
</AppPage>
