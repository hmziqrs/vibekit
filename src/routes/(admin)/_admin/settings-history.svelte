<script lang="ts">
  import { admin_common_all } from "#lib/paraglide/messages/admin_common_all.js";
  import { admin_common_key } from "#lib/paraglide/messages/admin_common_key.js";
  import { admin_reports_date } from "#lib/paraglide/messages/admin_reports_date.js";
  import { admin_settings_environment } from "#lib/paraglide/messages/admin_settings_environment.js";
  import { admin_settings_history_empty } from "#lib/paraglide/messages/admin_settings_history_empty.js";
  import { admin_settings_history_failed } from "#lib/paraglide/messages/admin_settings_history_failed.js";
  import { admin_settings_history_title } from "#lib/paraglide/messages/admin_settings_history_title.js";
  import { admin_settings_new_value } from "#lib/paraglide/messages/admin_settings_new_value.js";
  import { admin_settings_old_value } from "#lib/paraglide/messages/admin_settings_old_value.js";
  import { createQuery } from "@tanstack/svelte-query";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { getJson } from "#src/routes/(admin)/_admin/api.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";

  interface Version {
    configKey: string;
    createdAt: number;
    environment: string | null;
    id: string;
    newValue: string | null;
    oldValue: string | null;
  }

  const historyQuery = createQuery(() => ({
    queryFn: () => getJson<{ versions: Version[] }>("/api/admin/config/history?limit=20", admin_settings_history_failed()),
    queryKey: ["admin", "config-history"],
  }));

  const columns = $derived([
    { key: "configKey", label: admin_common_key() },
    { key: "environment", label: admin_settings_environment() },
    { key: "oldValue", label: admin_settings_old_value() },
    { key: "newValue", label: admin_settings_new_value() },
    { key: "date", label: admin_reports_date() },
  ]);
</script>

{#snippet cell(row: Version, key: string)}
  {#if key === "configKey"}
    <code dir="ltr" class="text-xs">{row.configKey}</code>
  {:else if key === "environment"}
    {row.environment ?? admin_common_all()}
  {:else if key === "oldValue"}
    <code dir="ltr" class="text-muted-foreground block max-w-32 truncate text-xs">{row.oldValue ?? "—"}</code>
  {:else if key === "newValue"}
    <code dir="ltr" class="block max-w-32 truncate text-xs">{row.newValue ?? "—"}</code>
  {:else}
    <span class="text-muted-foreground">
      {formatDate(row.createdAt, { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
    </span>
  {/if}
{/snippet}

<h2 class="text-lg font-semibold">{admin_settings_history_title()}</h2>
<ListTable
  {columns}
  {cell}
  rows={historyQuery.data?.versions ?? []}
  status={historyQuery.status}
  errorTitle={admin_settings_history_failed()}
  onRetry={() => historyQuery.refetch()}
  emptyText={admin_settings_history_empty()}
/>
