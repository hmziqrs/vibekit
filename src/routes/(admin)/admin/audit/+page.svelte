<script lang="ts">
  import { admin_audit_action } from "#lib/paraglide/messages/admin_audit_action.js";
  import { admin_audit_all } from "#lib/paraglide/messages/admin_audit_all.js";
  import { admin_audit_create } from "#lib/paraglide/messages/admin_audit_create.js";
  import { admin_audit_empty } from "#lib/paraglide/messages/admin_audit_empty.js";
  import { admin_audit_entity } from "#lib/paraglide/messages/admin_audit_entity.js";
  import { admin_audit_entity_id } from "#lib/paraglide/messages/admin_audit_entity_id.js";
  import { admin_audit_login } from "#lib/paraglide/messages/admin_audit_login.js";
  import { admin_audit_logout } from "#lib/paraglide/messages/admin_audit_logout.js";
  import { admin_audit_subtitle } from "#lib/paraglide/messages/admin_audit_subtitle.js";
  import { admin_audit_timestamp } from "#lib/paraglide/messages/admin_audit_timestamp.js";
  import { admin_audit_title } from "#lib/paraglide/messages/admin_audit_title.js";
  import { admin_audit_update } from "#lib/paraglide/messages/admin_audit_update.js";
  import { admin_common_delete } from "#lib/paraglide/messages/admin_common_delete.js";
  import { admin_users_column_user } from "#lib/paraglide/messages/admin_users_column_user.js";
  import TablePagination from "@hmziqrs/brand-svelte/blocks/app/table/table-pagination.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import TabStrip from "@hmziqrs/brand-svelte/components/tab-strip.svelte";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import { param, setQuery } from "#src/routes/(admin)/_admin/query.ts";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";

  import type { PageData } from "./$types";

  type AuditRow = PageData["logs"][number];

  let { data }: { data: PageData } = $props();

  const selectedAction = $derived(param("action"));

  const actions = $derived([
    { value: "all", label: admin_audit_all() },
    { value: "create", label: admin_audit_create() },
    { value: "update", label: admin_audit_update() },
    { value: "delete", label: admin_common_delete() },
    { value: "login", label: admin_audit_login() },
    { value: "logout", label: admin_audit_logout() },
  ]);

  const columns = $derived([
    { key: "action", label: admin_audit_action() },
    { key: "entity", label: admin_audit_entity() },
    { key: "entityId", label: admin_audit_entity_id() },
    { key: "user", label: admin_users_column_user() },
    { key: "time", label: admin_audit_timestamp() },
  ]);
</script>

{#snippet cell(log: AuditRow, key: string)}
  {#if key === "action"}
    <StatusTag status={log.action} />
  {:else if key === "entity"}
    {log.entityType}
  {:else if key === "entityId"}
    <code dir="ltr" class="text-muted-foreground text-xs">
      {log.entityId.length > 8 ? `${log.entityId.slice(0, 8)}…` : log.entityId}
    </code>
  {:else if key === "user"}
    {log.userEmail ?? "—"}
  {:else}
    <span class="text-muted-foreground">
      {formatDate(log.createdAt, { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
    </span>
  {/if}
{/snippet}

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_audit_title()} description={admin_audit_subtitle()} />
    <TabStrip
      driver="pressed"
      label={admin_audit_action()}
      items={actions}
      value={selectedAction || "all"}
      onvaluechange={(value: string) => setQuery({ action: value === "all" ? "" : value, page: "" })}
    />
    <ListTable {columns} {cell} rows={data.logs} emptyText={admin_audit_empty()} />
    {#if data.total > data.pageSize}
      <TablePagination
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        onPage={(next: number) => setQuery({ page: next })}
      />
    {/if}
  </div>
</AppPage>
