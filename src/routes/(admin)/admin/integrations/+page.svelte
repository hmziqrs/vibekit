<script lang="ts">
  import { admin_common_actions } from "#lib/paraglide/messages/admin_common_actions.js";
  import { admin_common_created } from "#lib/paraglide/messages/admin_common_created.js";
  import { admin_common_scopes } from "#lib/paraglide/messages/admin_common_scopes.js";
  import { admin_common_status } from "#lib/paraglide/messages/admin_common_status.js";
  import { admin_integrations_empty } from "#lib/paraglide/messages/admin_integrations_empty.js";
  import { admin_integrations_health } from "#lib/paraglide/messages/admin_integrations_health.js";
  import { admin_integrations_health_failed } from "#lib/paraglide/messages/admin_integrations_health_failed.js";
  import { admin_integrations_load_failed } from "#lib/paraglide/messages/admin_integrations_load_failed.js";
  import { admin_integrations_org_owner } from "#lib/paraglide/messages/admin_integrations_org_owner.js";
  import { admin_integrations_owner } from "#lib/paraglide/messages/admin_integrations_owner.js";
  import { admin_integrations_provider } from "#lib/paraglide/messages/admin_integrations_provider.js";
  import { admin_integrations_subtitle } from "#lib/paraglide/messages/admin_integrations_subtitle.js";
  import { admin_integrations_synced } from "#lib/paraglide/messages/admin_integrations_synced.js";
  import { admin_integrations_title } from "#lib/paraglide/messages/admin_integrations_title.js";
  import { admin_integrations_user_owner } from "#lib/paraglide/messages/admin_integrations_user_owner.js";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { createMutation, createQuery } from "@tanstack/svelte-query";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";

  interface Integration {
    createdAt: string;
    id: string;
    lastSyncedAt: string | null;
    organizationId: string | null;
    provider: string;
    scopes: string[];
    status: string;
    userId: string | null;
  }

  const integrationsQuery = createQuery(() => ({
    queryFn: () =>
      getJson<{ integrations: Integration[] }>("/api/admin/integrations", admin_integrations_load_failed()),
    queryKey: ["admin-integrations"],
  }));

  const healthMutation = createMutation(() => ({
    mutationFn: (id: string) =>
      send(`/api/admin/integrations/${id}/health`, "POST", admin_integrations_health_failed()),
    onSuccess: () => integrationsQuery.refetch(),
  }));

  function stamp(value: string): string {
    return formatDate(value, { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  const columns = $derived([
    { key: "provider", label: admin_integrations_provider() },
    { key: "status", label: admin_common_status() },
    { key: "owner", label: admin_integrations_owner() },
    { key: "scopes", label: admin_common_scopes() },
    { key: "synced", label: admin_integrations_synced() },
    { key: "created", label: admin_common_created() },
    { key: "actions", label: admin_common_actions(), end: true },
  ]);
</script>

{#snippet cell(row: Integration, key: string)}
  {#if key === "provider"}
    <span class="capitalize">{row.provider}</span>
  {:else if key === "status"}
    <StatusTag status={row.status} />
  {:else if key === "owner"}
    <span class="text-muted-foreground text-xs">
      {row.organizationId
        ? admin_integrations_org_owner({ id: row.organizationId.slice(0, 8) })
        : admin_integrations_user_owner({ id: (row.userId ?? "").slice(0, 8) })}
    </span>
  {:else if key === "scopes"}
    <span class="text-xs">{row.scopes.join(", ") || "-"}</span>
  {:else if key === "synced"}
    {row.lastSyncedAt ? stamp(row.lastSyncedAt) : "-"}
  {:else if key === "created"}
    {stamp(row.createdAt)}
  {:else}
    <Button variant="outline" size="xs" disabled={healthMutation.isPending} onclick={() => healthMutation.mutate(row.id)}>
      {admin_integrations_health()}
    </Button>
  {/if}
{/snippet}

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_integrations_title()} description={admin_integrations_subtitle()} />
    {#if healthMutation.isError}
      <Notice tone="destructive" title={healthMutation.error.message} />
    {/if}
    <ListTable
      {columns}
      {cell}
      rows={integrationsQuery.data?.integrations ?? []}
      status={integrationsQuery.status}
      errorTitle={admin_integrations_load_failed()}
      onRetry={() => integrationsQuery.refetch()}
      emptyText={admin_integrations_empty()}
    />
  </div>
</AppPage>
