<script lang="ts">
  import { admin_common_actions } from "#lib/paraglide/messages/admin_common_actions.js";
  import { admin_common_active } from "#lib/paraglide/messages/admin_common_active.js";
  import { admin_common_all } from "#lib/paraglide/messages/admin_common_all.js";
  import { admin_common_created } from "#lib/paraglide/messages/admin_common_created.js";
  import { admin_common_delete } from "#lib/paraglide/messages/admin_common_delete.js";
  import { admin_common_key } from "#lib/paraglide/messages/admin_common_key.js";
  import { admin_common_loading } from "#lib/paraglide/messages/admin_common_loading.js";
  import { admin_common_scopes } from "#lib/paraglide/messages/admin_common_scopes.js";
  import { admin_common_status } from "#lib/paraglide/messages/admin_common_status.js";
  import { admin_common_unknown } from "#lib/paraglide/messages/admin_common_unknown.js";
  import { admin_keys_delete_body } from "#lib/paraglide/messages/admin_keys_delete_body.js";
  import { admin_keys_delete_failed } from "#lib/paraglide/messages/admin_keys_delete_failed.js";
  import { admin_keys_delete_title } from "#lib/paraglide/messages/admin_keys_delete_title.js";
  import { admin_keys_empty } from "#lib/paraglide/messages/admin_keys_empty.js";
  import { admin_keys_expired } from "#lib/paraglide/messages/admin_keys_expired.js";
  import { admin_keys_load_failed } from "#lib/paraglide/messages/admin_keys_load_failed.js";
  import { admin_keys_per_minute } from "#lib/paraglide/messages/admin_keys_per_minute.js";
  import { admin_keys_requests } from "#lib/paraglide/messages/admin_keys_requests.js";
  import { admin_keys_revoke } from "#lib/paraglide/messages/admin_keys_revoke.js";
  import { admin_keys_revoke_body } from "#lib/paraglide/messages/admin_keys_revoke_body.js";
  import { admin_keys_revoke_failed } from "#lib/paraglide/messages/admin_keys_revoke_failed.js";
  import { admin_keys_revoke_title } from "#lib/paraglide/messages/admin_keys_revoke_title.js";
  import { admin_keys_revoked } from "#lib/paraglide/messages/admin_keys_revoked.js";
  import { admin_keys_search } from "#lib/paraglide/messages/admin_keys_search.js";
  import { admin_keys_title } from "#lib/paraglide/messages/admin_keys_title.js";
  import { admin_keys_total } from "#lib/paraglide/messages/admin_keys_total.js";
  import { admin_users_column_user } from "#lib/paraglide/messages/admin_users_column_user.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import CollectionToolbar from "@hmziqrs/brand-svelte/blocks/app/collection/collection-toolbar.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import TablePagination from "@hmziqrs/brand-svelte/blocks/app/table/table-pagination.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import TabStrip from "@hmziqrs/brand-svelte/components/tab-strip.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { createQuery } from "@tanstack/svelte-query";

  import { formatDate, formatNumber } from "#lib/i18n.svelte.ts";
  import { confirmed, getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import { pageParam, param, setQuery } from "#src/routes/(admin)/_admin/query.ts";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";

  interface ApiKeyRow {
    createdAt: string;
    expiresAt: string | null;
    id: string;
    keyPrefix: string;
    name: string;
    rateLimit: number | null;
    requestCount: number;
    revokedAt: string | null;
    scopes: string[];
    userEmail: string;
    userName: string | null;
  }

  const PAGE_SIZE = 20;

  let target = $state<ApiKeyRow | null>(null);
  let showRevoke = $state(false);
  let showDelete = $state(false);

  const search = $derived(param("q"));
  const statusFilter = $derived(param("status"));
  const pageNum = $derived(pageParam());

  const keysQuery = createQuery(() => {
    const params = new URLSearchParams({ page: String(pageNum), limit: String(PAGE_SIZE) });
    if (search) params.set("search", search);
    if (statusFilter) params.set("status", statusFilter);
    return {
      queryFn: () =>
        getJson<{ apiKeys: ApiKeyRow[]; total: number }>(`/api/admin/api-keys?${params}`, admin_keys_load_failed()),
      queryKey: ["admin", "api-keys", { page: pageNum, search, status: statusFilter }],
      retry: 1,
    };
  });

  function act(path: string, method: string, fallback: string) {
    return confirmed(async () => {
      await send(`/api/admin/api-keys/${target?.id}${path}`, method, fallback);
      await keysQuery.refetch();
    });
  }

  function statusOf(key: ApiKeyRow) {
    if (key.revokedAt) return { status: "revoked", label: admin_keys_revoked() };
    if (key.expiresAt && new Date(key.expiresAt) < new Date()) return { status: "expired", label: admin_keys_expired() };
    return { status: "active", label: admin_common_active() };
  }

  function formatScopes(scopes: string[]): string {
    if (scopes.length <= 2) return scopes.join(", ");
    return `${scopes.slice(0, 2).join(", ")} +${scopes.length - 2}`;
  }

  const revokeKey = () => act("/revoke", "POST", admin_keys_revoke_failed());
  const deleteKey = () => act("", "DELETE", admin_keys_delete_failed());

  const columns = $derived([
    { key: "key", label: admin_common_key() },
    { key: "user", label: admin_users_column_user() },
    { key: "scopes", label: admin_common_scopes() },
    { key: "requests", label: admin_keys_requests() },
    { key: "status", label: admin_common_status() },
    { key: "created", label: admin_common_created() },
    { key: "actions", label: admin_common_actions(), end: true },
  ]);

  const tabs = $derived([
    { value: "all", label: admin_common_all() },
    { value: "active", label: admin_common_active() },
    { value: "revoked", label: admin_keys_revoked() },
  ]);
</script>

{#snippet cell(key: ApiKeyRow, column: string)}
  {#if column === "key"}
    <p class="font-medium">{key.name}</p>
    <code dir="ltr" class="text-muted-foreground text-xs">{key.keyPrefix}…</code>
  {:else if column === "user"}
    <p>{key.userName ?? admin_common_unknown()}</p>
    <p class="text-muted-foreground text-sm">{key.userEmail}</p>
  {:else if column === "scopes"}
    <span class="text-muted-foreground">{formatScopes(key.scopes)}</span>
  {:else if column === "requests"}
    <span class="text-muted-foreground">{formatNumber(key.requestCount)}</span>
    {#if key.rateLimit}
      <p class="text-muted-foreground text-xs">{admin_keys_per_minute({ limit: key.rateLimit })}</p>
    {/if}
  {:else if column === "status"}
    <StatusTag {...statusOf(key)} />
  {:else if column === "created"}
    <span class="text-muted-foreground">{formatDate(key.createdAt)}</span>
  {:else}
    <div class="flex justify-end gap-2">
      {#if !key.revokedAt}
        <Button
          variant="outline"
          size="xs"
          onclick={() => {
            target = key;
            showRevoke = true;
          }}
        >
          {admin_keys_revoke()}
        </Button>
      {/if}
      <Button
        variant="destructive"
        size="xs"
        onclick={() => {
          target = key;
          showDelete = true;
        }}
      >
        {admin_common_delete()}
      </Button>
    </div>
  {/if}
{/snippet}

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader
      title={admin_keys_title()}
      description={keysQuery.data ? admin_keys_total({ count: keysQuery.data.total }) : admin_common_loading()}
    />
    <CollectionToolbar
      search={{
        value: search,
        label: admin_keys_search(),
        placeholder: admin_keys_search(),
        onChange: (value: string) => setQuery({ q: value, page: "" }),
      }}
      clearFiltersHref={search || statusFilter ? localizeHref("/admin/api-keys") : undefined}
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
      rows={keysQuery.data?.apiKeys ?? []}
      status={keysQuery.status}
      errorTitle={admin_keys_load_failed()}
      onRetry={() => keysQuery.refetch()}
      emptyText={admin_keys_empty()}
    />
    {#if keysQuery.data && keysQuery.data.total > PAGE_SIZE}
      <TablePagination
        page={pageNum}
        pageSize={PAGE_SIZE}
        total={keysQuery.data.total}
        onPage={(next: number) => setQuery({ page: next })}
      />
    {/if}
  </div>
</AppPage>

<ConfirmAction
  bind:open={showRevoke}
  title={admin_keys_revoke_title()}
  description={admin_keys_revoke_body()}
  confirmLabel={admin_keys_revoke()}
  onConfirm={revokeKey}
/>
<ConfirmAction
  bind:open={showDelete}
  title={admin_keys_delete_title()}
  description={admin_keys_delete_body()}
  confirmLabel={admin_common_delete()}
  onConfirm={deleteKey}
/>
