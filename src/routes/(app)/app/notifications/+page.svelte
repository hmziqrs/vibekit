<script lang="ts">
  import { common_delete } from "#lib/paraglide/messages/common_delete.js";
  import { nav_app_notifications } from "#lib/paraglide/messages/nav_app_notifications.js";
  import { notifications_delete_all } from "#lib/paraglide/messages/notifications_delete_all.js";
  import { notifications_delete_all_description } from "#lib/paraglide/messages/notifications_delete_all_description.js";
  import { notifications_delete_one } from "#lib/paraglide/messages/notifications_delete_one.js";
  import { notifications_delete_selected } from "#lib/paraglide/messages/notifications_delete_selected.js";
  import { notifications_filter_read } from "#lib/paraglide/messages/notifications_filter_read.js";
  import { notifications_filter_type } from "#lib/paraglide/messages/notifications_filter_type.js";
  import { notifications_load_failed } from "#lib/paraglide/messages/notifications_load_failed.js";
  import { notifications_mark_all_read } from "#lib/paraglide/messages/notifications_mark_all_read.js";
  import { notifications_mark_read } from "#lib/paraglide/messages/notifications_mark_read.js";
  import { notifications_none } from "#lib/paraglide/messages/notifications_none.js";
  import { notifications_read } from "#lib/paraglide/messages/notifications_read.js";
  import { notifications_select } from "#lib/paraglide/messages/notifications_select.js";
  import { notifications_type_info } from "#lib/paraglide/messages/notifications_type_info.js";
  import { notifications_type_warning } from "#lib/paraglide/messages/notifications_type_warning.js";
  import { notifications_unread } from "#lib/paraglide/messages/notifications_unread.js";
  import { notifications_update_failed } from "#lib/paraglide/messages/notifications_update_failed.js";
  import { status_error } from "#lib/paraglide/messages/status_error.js";
  import { status_success } from "#lib/paraglide/messages/status_success.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import { Checkbox } from "@hmziqrs/brand-svelte/ui/checkbox";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import CollectionToolbar from "@hmziqrs/brand-svelte/blocks/app/collection/collection-toolbar.svelte";
  import FilterChip from "@hmziqrs/brand-svelte/blocks/app/collection/filter-chip.svelte";
  import TablePagination from "@hmziqrs/brand-svelte/blocks/app/table/table-pagination.svelte";
  import Check from "@lucide/svelte/icons/check";
  import Trash from "@lucide/svelte/icons/trash-2";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { MAX_READ_IDS } from "#lib/domains/notifications/contract.ts";
  import { notificationText } from "#lib/domains/notifications/notification-text.ts";
  import { formatTimeAgo } from "#lib/notification-utils.ts";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { attempt, errorText, request } from "#src/routes/(app)/errors.ts";
  import { pageParam, setParams, withParams } from "#src/routes/(app)/url-state.ts";

  interface NotificationData {
    body: string | null;
    createdAt: string;
    entityId: string | null;
    entityType: string | null;
    id: string;
    link: string | null;
    metadata: string | null;
    readAt: string | null;
    title: string;
    type: "error" | "info" | "success" | "warning";
  }

  const PAGE_SIZE = 20;
  const queryClient = useQueryClient();

  const filterType = $derived(page.url.searchParams.get("type") ?? "all");
  const filterRead = $derived(page.url.searchParams.get("read") ?? "all");
  const currentPage = $derived(pageParam(page.url, "p"));

  let mutationError = $state("");
  let selectedIds = $state<string[]>([]);
  let deleting = $state(false);
  let deleteAllOpen = $state(false);

  const notificationsQuery = createQuery(() => ({
    queryFn: () =>
      request<{ notifications: NotificationData[]; total: number }>(
        `/api/notifications?limit=${PAGE_SIZE}&page=${currentPage}`,
        notifications_load_failed(),
      ),
    queryKey: ["notifications", "page", currentPage],
  }));

  const filtered = $derived(
    (notificationsQuery.data?.notifications ?? []).filter((n) => {
      if (filterType !== "all" && n.type !== filterType) return false;
      if (filterRead === "unread" && n.readAt) return false;
      return !(filterRead === "read" && !n.readAt);
    }),
  );

  const typeOptions = $derived(
    (["info", "success", "warning", "error"] as const).map((value) => ({ value, label: typeLabel(value) })),
  );
  const readOptions = $derived([
    { value: "unread", label: notifications_unread() },
    { value: "read", label: notifications_read() },
  ]);

  function typeLabel(type: NotificationData["type"]) {
    const labels = {
      info: () => notifications_type_info(),
      success: () => status_success(),
      warning: () => notifications_type_warning(),
      error: () => status_error(),
    };
    return labels[type]();
  }

  function typeTone(type: NotificationData["type"]) {
    return type === "error" ? "destructive" : type;
  }

  async function mutate(url: string, method: string, body?: unknown) {
    mutationError = "";
    try {
      await request(url, notifications_update_failed(), method, body);
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
      return true;
    } catch (error) {
      mutationError = errorText(error, notifications_update_failed());
      return false;
    }
  }

  const markAsRead = (id: string) => mutate(`/api/notifications/${id}/read`, "PATCH");

  const shownIds = new Set<string>();
  $effect(() => {
    for (const { id } of filtered) shownIds.add(id);
  });
  const markAllRead = () =>
    mutate("/api/notifications/read-all", "PATCH", { ids: [...shownIds].slice(-MAX_READ_IDS) });

  async function deleteNotification(id: string) {
    if (await mutate(`/api/notifications/${id}`, "DELETE")) {
      selectedIds = selectedIds.filter((selected) => selected !== id);
    }
  }

  async function deleteSelected() {
    deleting = true;
    if (await mutate("/api/notifications/bulk-delete", "POST", { ids: selectedIds })) selectedIds = [];
    deleting = false;
  }

  function deleteAll() {
    return attempt(async () => {
      await request("/api/notifications/bulk-delete", notifications_update_failed(), "POST", {});
      selectedIds = [];
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    }, notifications_update_failed());
  }

  function toggleSelect(id: string) {
    selectedIds = selectedIds.includes(id) ? selectedIds.filter((s) => s !== id) : [...selectedIds, id];
  }

  function open(n: NotificationData) {
    if (!n.readAt) void markAsRead(n.id);
    const link =
      n.link ?? (n.entityType && n.entityId ? `/${n.entityType.replace("_", "-")}/${n.entityId}` : null);
    if (link) void goto(localizeHref(link));
  }
</script>

<ConfirmAction
  bind:open={deleteAllOpen}
  title={notifications_delete_all()}
  description={notifications_delete_all_description()}
  confirmLabel={notifications_delete_all()}
  onConfirm={deleteAll}
/>

<AppPage>
  <div class="flex flex-col gap-6">
    {#snippet actions()}
      {#if selectedIds.length > 0}
        <Button variant="destructive" size="sm" onclick={deleteSelected} disabled={deleting}>
          {notifications_delete_selected({ total: selectedIds.length })}
        </Button>
      {/if}
      <Button variant="outline" size="sm" onclick={markAllRead}>
        {notifications_mark_all_read()}
      </Button>
      <Button variant="outline" size="sm" onclick={() => (deleteAllOpen = true)} disabled={deleting}>
        {notifications_delete_all()}
      </Button>
    {/snippet}
    <AppPageHeader title={nav_app_notifications()} {actions} />

    {#snippet filters()}
      <FilterChip
        label={notifications_filter_type()}
        name="type"
        multiple={false}
        options={typeOptions}
        value={filterType === "all" ? [] : [filterType]}
        onChange={(value: string[]) => setParams(page.url, { type: value[0] ?? null })}
        onRemove={() => setParams(page.url, { type: null })}
      />
      <FilterChip
        label={notifications_filter_read()}
        name="read"
        multiple={false}
        options={readOptions}
        value={filterRead === "all" ? [] : [filterRead]}
        onChange={(value: string[]) => setParams(page.url, { read: value[0] ?? null })}
        onRemove={() => setParams(page.url, { read: null })}
      />
    {/snippet}
    <CollectionToolbar {filters} />

    {#if mutationError}
      <Notice tone="destructive" title={mutationError} />
    {/if}

    {#if notificationsQuery.isPending}
      <Skeleton shape="details" rows={5} />
    {:else if notificationsQuery.error}
      <ErrorState
        size="compact"
        title={notifications_load_failed()}
        retry
        onRetry={() => void notificationsQuery.refetch()}
      />
    {:else if filtered.length === 0}
      <EmptyState title={notifications_none()} />
    {:else}
      <ul class="flex flex-col divide-y divide-border rounded-card border border-border">
        {#each filtered as n (n.id)}
          {const text = $derived(notificationText(n))}
          <li class="flex items-start gap-3 p-4">
            <Checkbox
              checked={selectedIds.includes(n.id)}
              onCheckedChange={() => toggleSelect(n.id)}
              aria-label={notifications_select()}
            />
            <button type="button" class="min-w-0 flex-1 text-start" onclick={() => open(n)}>
              <span class="flex flex-wrap items-center gap-2">
                <span class={n.readAt ? "text-sm text-muted-foreground" : "text-sm font-medium"}><bdi>{text.title}</bdi></span>
                <Tag tone={typeTone(n.type)}>{typeLabel(n.type)}</Tag>
              </span>
              {#if text.body}
                <span class="mt-1 block text-sm text-muted-foreground"><bdi>{text.body}</bdi></span>
              {/if}
              <span class="mt-1 block text-xs text-muted-foreground">{formatTimeAgo(n.createdAt)}</span>
            </button>
            {#if !n.readAt}
              <Button
                variant="ghost"
                size="sm"
                aria-label={notifications_mark_read()}
                title={notifications_mark_read()}
                onclick={() => markAsRead(n.id)}
              >
                <Check class="lucide" aria-hidden="true" />
              </Button>
            {/if}
            <Button
              variant="ghost"
              size="sm"
              aria-label={notifications_delete_one()}
              title={common_delete()}
              onclick={() => deleteNotification(n.id)}
            >
              <Trash class="lucide" aria-hidden="true" />
            </Button>
          </li>
        {/each}
      </ul>
      <TablePagination
        page={currentPage}
        pageSize={PAGE_SIZE}
        total={notificationsQuery.data?.total ?? 0}
        pageHref={(next: number) => withParams(page.url, { p: next > 1 ? String(next) : null })}
      />
    {/if}
  </div>
</AppPage>
