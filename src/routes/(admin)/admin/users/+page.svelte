<script lang="ts">
  import { admin_common_actions } from "#lib/paraglide/messages/admin_common_actions.js";
  import { admin_common_active } from "#lib/paraglide/messages/admin_common_active.js";
  import { admin_common_all } from "#lib/paraglide/messages/admin_common_all.js";
  import { admin_common_delete } from "#lib/paraglide/messages/admin_common_delete.js";
  import { admin_common_joined } from "#lib/paraglide/messages/admin_common_joined.js";
  import { admin_common_status } from "#lib/paraglide/messages/admin_common_status.js";
  import { admin_users_activate } from "#lib/paraglide/messages/admin_users_activate.js";
  import { admin_users_column_role } from "#lib/paraglide/messages/admin_users_column_role.js";
  import { admin_users_column_user } from "#lib/paraglide/messages/admin_users_column_user.js";
  import { admin_users_delete_body } from "#lib/paraglide/messages/admin_users_delete_body.js";
  import { admin_users_delete_failed } from "#lib/paraglide/messages/admin_users_delete_failed.js";
  import { admin_users_delete_title } from "#lib/paraglide/messages/admin_users_delete_title.js";
  import { admin_users_demote_long } from "#lib/paraglide/messages/admin_users_demote_long.js";
  import { admin_users_empty } from "#lib/paraglide/messages/admin_users_empty.js";
  import { admin_users_impersonate } from "#lib/paraglide/messages/admin_users_impersonate.js";
  import { admin_users_load_failed } from "#lib/paraglide/messages/admin_users_load_failed.js";
  import { admin_users_promote_long } from "#lib/paraglide/messages/admin_users_promote_long.js";
  import { admin_users_role_failed } from "#lib/paraglide/messages/admin_users_role_failed.js";
  import { admin_users_row_actions } from "#lib/paraglide/messages/admin_users_row_actions.js";
  import { admin_users_search } from "#lib/paraglide/messages/admin_users_search.js";
  import { admin_users_status_failed } from "#lib/paraglide/messages/admin_users_status_failed.js";
  import { admin_users_subtitle } from "#lib/paraglide/messages/admin_users_subtitle.js";
  import { admin_users_suspend } from "#lib/paraglide/messages/admin_users_suspend.js";
  import { admin_users_suspended } from "#lib/paraglide/messages/admin_users_suspended.js";
  import { admin_users_title } from "#lib/paraglide/messages/admin_users_title.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import CollectionToolbar from "@hmziqrs/brand-svelte/blocks/app/collection/collection-toolbar.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import RowActions from "@hmziqrs/brand-svelte/blocks/app/table/row-actions.svelte";
  import TablePagination from "@hmziqrs/brand-svelte/blocks/app/table/table-pagination.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import TabStrip from "@hmziqrs/brand-svelte/components/tab-strip.svelte";
  import { createQuery } from "@tanstack/svelte-query";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { attempt, confirmed, getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import ImpersonateDialog from "#src/routes/(admin)/_admin/impersonate-dialog.svelte";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import { pageParam, param, setQuery } from "#src/routes/(admin)/_admin/query.ts";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";

  interface UserRow {
    id: string;
    name: string | null;
    email: string;
    role: "user" | "admin" | null;
    status: "active" | "suspended" | null;
    createdAt: string;
  }

  const PAGE_SIZE = 20;

  let impersonateTarget = $state<UserRow | null>(null);
  let deleteTarget = $state<UserRow | null>(null);
  let showDelete = $state(false);
  let mutationError = $state("");

  const search = $derived(param("q"));
  const statusFilter = $derived(param("status"));
  const pageNum = $derived(pageParam());

  const usersQuery = createQuery(() => {
    const params = new URLSearchParams({ page: String(pageNum), limit: String(PAGE_SIZE) });
    if (search) params.set("search", search);
    if (statusFilter) params.set("status", statusFilter);
    return {
      queryFn: () => getJson<{ users: UserRow[]; total: number }>(`/api/admin/users?${params}`, admin_users_load_failed()),
      queryKey: ["admin", "users", { page: pageNum, search, status: statusFilter }],
      retry: 1,
    };
  });

  async function patchUser(user: UserRow, patch: Record<string, string>, fallback: string) {
    mutationError = await attempt(async () => {
      await send(`/api/admin/users/${user.id}`, "PATCH", fallback, patch);
      await usersQuery.refetch();
    });
  }

  function deleteUser() {
    return confirmed(async () => {
      await send(`/api/admin/users/${deleteTarget?.id}`, "DELETE", admin_users_delete_failed());
      await usersQuery.refetch();
    });
  }

  function actionsFor(user: UserRow) {
    const active = user.status === "active";
    return [
      user.role === "admin"
        ? { label: admin_users_demote_long(), onSelect: () => patchUser(user, { role: "user" }, admin_users_role_failed()) }
        : { label: admin_users_promote_long(), onSelect: () => patchUser(user, { role: "admin" }, admin_users_role_failed()) },
      {
        label: active ? admin_users_suspend() : admin_users_activate(),
        onSelect: () => patchUser(user, { status: active ? "suspended" : "active" }, admin_users_status_failed()),
      },
      { label: admin_users_impersonate(), onSelect: () => (impersonateTarget = user) },
      {
        label: admin_common_delete(),
        tone: "destructive" as const,
        onSelect: () => {
          deleteTarget = user;
          showDelete = true;
        },
      },
    ];
  }

  const columns = $derived([
    { key: "user", label: admin_users_column_user() },
    { key: "role", label: admin_users_column_role() },
    { key: "status", label: admin_common_status() },
    { key: "joined", label: admin_common_joined() },
    { key: "actions", label: admin_common_actions(), end: true },
  ]);

  const tabs = $derived([
    { value: "all", label: admin_common_all() },
    { value: "active", label: admin_common_active() },
    { value: "suspended", label: admin_users_suspended() },
  ]);
</script>

<ConfirmAction
  bind:open={showDelete}
  title={admin_users_delete_title()}
  description={admin_users_delete_body()}
  confirmLabel={admin_common_delete()}
  onConfirm={deleteUser}
/>
<ImpersonateDialog bind:target={impersonateTarget} />

{#snippet cell(user: UserRow, key: string)}
  {#if key === "user"}
    <a href={localizeHref(`/admin/users/${user.id}`)} class="hover:text-brand-ink block">
      <span class="block font-medium">{user.name || "—"}</span>
      <span class="text-muted-foreground block text-sm">{user.email}</span>
    </a>
  {:else if key === "role"}
    <StatusTag status={user.role ?? "user"} />
  {:else if key === "status"}
    <StatusTag status={user.status ?? "active"} />
  {:else if key === "joined"}
    <span class="text-muted-foreground">{formatDate(user.createdAt)}</span>
  {:else}
    <RowActions label={admin_users_row_actions()} items={actionsFor(user)} />
  {/if}
{/snippet}

<AppPage>
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_users_title()} description={admin_users_subtitle()} />
    {#if mutationError}
      <Notice tone="destructive" title={mutationError} />
    {/if}
    <CollectionToolbar
      search={{
        value: search,
        label: admin_users_search(),
        placeholder: admin_users_search(),
        onChange: (value: string) => setQuery({ q: value, page: "" }),
      }}
    >
      {#snippet filters()}
        <TabStrip
          driver="pressed"
          label={admin_common_status()}
          items={tabs}
          value={statusFilter || "all"}
          onvaluechange={(value: string) => setQuery({ status: value === "all" ? "" : value, page: "" })}
        />
      {/snippet}
    </CollectionToolbar>
    <ListTable
      {columns}
      {cell}
      rows={usersQuery.data?.users ?? []}
      status={usersQuery.status}
      errorTitle={admin_users_load_failed()}
      onRetry={() => usersQuery.refetch()}
      emptyText={admin_users_empty()}
    />
    {#if usersQuery.data && usersQuery.data.total > PAGE_SIZE}
      <TablePagination
        page={pageNum}
        pageSize={PAGE_SIZE}
        total={usersQuery.data.total}
        onPage={(next: number) => setQuery({ page: next })}
      />
    {/if}
  </div>
</AppPage>
