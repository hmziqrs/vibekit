<script lang="ts">
  import { common_actions } from "#lib/paraglide/messages/common_actions.js";
  import { common_all } from "#lib/paraglide/messages/common_all.js";
  import { common_created } from "#lib/paraglide/messages/common_created.js";
  import { common_delete } from "#lib/paraglide/messages/common_delete.js";
  import { common_edit } from "#lib/paraglide/messages/common_edit.js";
  import { common_name } from "#lib/paraglide/messages/common_name.js";
  import { common_status } from "#lib/paraglide/messages/common_status.js";
  import { items_archive } from "#lib/paraglide/messages/items_archive.js";
  import { items_create } from "#lib/paraglide/messages/items_create.js";
  import { items_create_first } from "#lib/paraglide/messages/items_create_first.js";
  import { items_delete_description } from "#lib/paraglide/messages/items_delete_description.js";
  import { items_delete_failed } from "#lib/paraglide/messages/items_delete_failed.js";
  import { items_delete_title } from "#lib/paraglide/messages/items_delete_title.js";
  import { items_empty } from "#lib/paraglide/messages/items_empty.js";
  import { items_load_failed } from "#lib/paraglide/messages/items_load_failed.js";
  import { items_no_match } from "#lib/paraglide/messages/items_no_match.js";
  import { items_restore } from "#lib/paraglide/messages/items_restore.js";
  import { items_search_label } from "#lib/paraglide/messages/items_search_label.js";
  import { items_search_placeholder } from "#lib/paraglide/messages/items_search_placeholder.js";
  import { items_sort_label } from "#lib/paraglide/messages/items_sort_label.js";
  import { items_sort_name_asc } from "#lib/paraglide/messages/items_sort_name_asc.js";
  import { items_sort_name_desc } from "#lib/paraglide/messages/items_sort_name_desc.js";
  import { items_sort_newest } from "#lib/paraglide/messages/items_sort_newest.js";
  import { items_sort_oldest } from "#lib/paraglide/messages/items_sort_oldest.js";
  import { items_sort_updated } from "#lib/paraglide/messages/items_sort_updated.js";
  import { items_status_filter } from "#lib/paraglide/messages/items_status_filter.js";
  import { items_update_failed } from "#lib/paraglide/messages/items_update_failed.js";
  import { nav_app_items } from "#lib/paraglide/messages/nav_app_items.js";
  import { status_active } from "#lib/paraglide/messages/status_active.js";
  import { status_archived } from "#lib/paraglide/messages/status_archived.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import * as Table from "@hmziqrs/brand-svelte/ui/table";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import AppTableFrame from "@hmziqrs/brand-svelte/blocks/app/table/app-table-frame.svelte";
  import CollectionToolbar from "@hmziqrs/brand-svelte/blocks/app/collection/collection-toolbar.svelte";
  import SortMenu from "@hmziqrs/brand-svelte/blocks/app/collection/sort-menu.svelte";
  import TabStrip from "@hmziqrs/brand-svelte/components/tab-strip.svelte";
  import TablePagination from "@hmziqrs/brand-svelte/blocks/app/table/table-pagination.svelte";
  import Archive from "@lucide/svelte/icons/archive";
  import ArchiveRestore from "@lucide/svelte/icons/archive-restore";
  import Pencil from "@lucide/svelte/icons/pencil";
  import Plus from "@lucide/svelte/icons/plus";
  import Trash from "@lucide/svelte/icons/trash-2";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

  import { page } from "$app/state";
  import { formatDate } from "#lib/i18n.svelte.ts";
  import type { ItemData } from "#lib/types.ts";
  import { attempt, errorText, request } from "#src/routes/(app)/errors.ts";
  import { statusLabel, statusTone } from "#src/routes/(app)/labels.ts";
  import { pageParam, setParams, withParams } from "#src/routes/(app)/url-state.ts";

  const PAGE_SIZE = 20;
  const queryClient = useQueryClient();

  const statusFilter = $derived(page.url.searchParams.get("status") ?? "active");
  const search = $derived(page.url.searchParams.get("search") ?? "");
  const sortBy = $derived(page.url.searchParams.get("sort") ?? "createdAt");
  const pageNum = $derived(pageParam(page.url));

  let deleteTarget = $state<ItemData | null>(null);
  let deleteOpen = $state(false);
  let mutationError = $state("");

  const itemsQuery = createQuery(() => ({
    queryFn: () => {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search) params.set("search", search);
      if (sortBy !== "createdAt") params.set("sort", sortBy);
      params.set("page", String(pageNum));
      params.set("limit", String(PAGE_SIZE));
      return request<{ items: ItemData[]; total: number }>(`/api/items?${params}`, items_load_failed());
    },
    queryKey: ["items", { page: pageNum, search, sort: sortBy, status: statusFilter }],
  }));

  const statusTabs = $derived(
    [
      { value: "all", label: common_all() },
      { value: "active", label: status_active() },
      { value: "archived", label: status_archived() },
    ].map((tab) => ({ ...tab, href: withParams(page.url, { status: tab.value, page: null }) })),
  );

  const sortOptions = $derived([
    { value: "createdAt", label: items_sort_newest() },
    { value: "-createdAt", label: items_sort_oldest() },
    { value: "name", label: items_sort_name_asc() },
    { value: "-name", label: items_sort_name_desc() },
    { value: "status", label: common_status() },
    { value: "-updatedAt", label: items_sort_updated() },
  ]);

  async function toggleArchive(item: ItemData) {
    mutationError = "";
    try {
      await request(`/api/items/${item.id}`, items_update_failed(), "PATCH", {
        status: item.status === "active" ? "archived" : "active",
      });
      await queryClient.invalidateQueries({ queryKey: ["items"] });
    } catch (error) {
      mutationError = errorText(error, items_update_failed());
    }
  }

  function deleteItem() {
    return attempt(async () => {
      await request(`/api/items/${deleteTarget?.id}`, items_delete_failed(), "DELETE");
      await queryClient.invalidateQueries({ queryKey: ["items"] });
    }, items_delete_failed());
  }
</script>

<ConfirmAction
  bind:open={deleteOpen}
  title={items_delete_title()}
  description={items_delete_description()}
  confirmLabel={common_delete()}
  onConfirm={deleteItem}
/>

<AppPage>
  <div class="flex flex-col gap-6">
    {#snippet actions()}
      <Button href={localizeHref("/app/items/new")}><Plus class="lucide" aria-hidden="true" />{items_create()}</Button>
    {/snippet}
    <AppPageHeader title={nav_app_items()} {actions} />

    <TabStrip driver="route" label={items_status_filter()} items={statusTabs} value={statusFilter} />

    {#snippet sort()}
      <SortMenu
        label={items_sort_label()}
        options={sortOptions}
        value={sortBy}
        onSort={(value: string) => setParams(page.url, { sort: value === "createdAt" ? null : value, page: null })}
      />
    {/snippet}
    <CollectionToolbar
      search={{
        value: search,
        label: items_search_label(),
        placeholder: items_search_placeholder(),
        onChange: (value: string) => setParams(page.url, { search: value, page: null }),
      }}
      {sort}
    />

    {#if mutationError}
      <Notice tone="destructive" title={mutationError} />
    {/if}

    {#if itemsQuery.isPending}
      <Skeleton shape="table" rows={5} />
    {:else if itemsQuery.error}
      <ErrorState size="compact" title={items_load_failed()} retry onRetry={() => void itemsQuery.refetch()} />
    {:else if !itemsQuery.data?.items.length}
      <EmptyState title={search ? items_no_match() : items_empty()}>
        {#snippet actions()}
          {#if !search}
            <Button href={localizeHref("/app/items/new")}>{items_create_first()}</Button>
          {/if}
        {/snippet}
      </EmptyState>
    {:else}
      <AppTableFrame>
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>{common_name()}</Table.Head>
              <Table.Head>{common_created()}</Table.Head>
              <Table.Head>{common_status()}</Table.Head>
              <Table.Head class="text-end">{common_actions()}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each itemsQuery.data.items as item (item.id)}
              {const toggleLabel = $derived(item.status === "active" ? items_archive() : items_restore())}
              <Table.Row>
                <Table.Cell><a href={localizeHref(`/app/items/${item.id}/edit`)} class="font-medium">{item.name}</a></Table.Cell>
                <Table.Cell>{formatDate(item.createdAt, { day: "numeric", month: "short", year: "numeric" })}</Table.Cell>
                <Table.Cell><Tag tone={statusTone(item.status)}>{statusLabel(item.status)}</Tag></Table.Cell>
                <Table.Cell class="text-end">
                  <Button variant="ghost" size="sm" aria-label={toggleLabel} title={toggleLabel} onclick={() => toggleArchive(item)}>
                    {#if item.status === "active"}
                      <Archive class="lucide" aria-hidden="true" />
                    {:else}
                      <ArchiveRestore class="lucide" aria-hidden="true" />
                    {/if}
                  </Button>
                  <Button variant="ghost" size="sm" href={localizeHref(`/app/items/${item.id}/edit`)} aria-label={common_edit()} title={common_edit()}>
                    <Pencil class="lucide" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={common_delete()}
                    title={common_delete()}
                    onclick={() => {
                      deleteTarget = item;
                      deleteOpen = true;
                    }}
                  >
                    <Trash class="lucide" aria-hidden="true" />
                  </Button>
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
        <TablePagination
          page={pageNum}
          pageSize={PAGE_SIZE}
          total={itemsQuery.data.total}
          pageHref={(next: number) => withParams(page.url, { page: next > 1 ? String(next) : null })}
        />
      </AppTableFrame>
    {/if}
  </div>
</AppPage>
