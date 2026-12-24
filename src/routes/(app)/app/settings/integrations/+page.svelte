<script lang="ts">
  import { api_keys_scopes } from "#lib/paraglide/messages/api_keys_scopes.js";
  import { common_actions } from "#lib/paraglide/messages/common_actions.js";
  import { common_never } from "#lib/paraglide/messages/common_never.js";
  import { common_status } from "#lib/paraglide/messages/common_status.js";
  import { integrations_active_title } from "#lib/paraglide/messages/integrations_active_title.js";
  import { integrations_connect } from "#lib/paraglide/messages/integrations_connect.js";
  import { integrations_connect_failed } from "#lib/paraglide/messages/integrations_connect_failed.js";
  import { integrations_connected } from "#lib/paraglide/messages/integrations_connected.js";
  import { integrations_description } from "#lib/paraglide/messages/integrations_description.js";
  import { integrations_disconnect } from "#lib/paraglide/messages/integrations_disconnect.js";
  import { integrations_disconnect_body } from "#lib/paraglide/messages/integrations_disconnect_body.js";
  import { integrations_disconnect_failed } from "#lib/paraglide/messages/integrations_disconnect_failed.js";
  import { integrations_disconnect_title } from "#lib/paraglide/messages/integrations_disconnect_title.js";
  import { integrations_last_synced } from "#lib/paraglide/messages/integrations_last_synced.js";
  import { integrations_load_failed } from "#lib/paraglide/messages/integrations_load_failed.js";
  import { integrations_not_configured } from "#lib/paraglide/messages/integrations_not_configured.js";
  import { integrations_provider } from "#lib/paraglide/messages/integrations_provider.js";
  import { integrations_providers_failed } from "#lib/paraglide/messages/integrations_providers_failed.js";
  import { integrations_refresh } from "#lib/paraglide/messages/integrations_refresh.js";
  import { integrations_refresh_failed } from "#lib/paraglide/messages/integrations_refresh_failed.js";
  import { nav_app_integrations } from "#lib/paraglide/messages/nav_app_integrations.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import * as Table from "@hmziqrs/brand-svelte/ui/table";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import * as Card from "@hmziqrs/brand-svelte/ui/card";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import AppTableFrame from "@hmziqrs/brand-svelte/blocks/app/table/app-table-frame.svelte";
  import { createMutation, createQuery } from "@tanstack/svelte-query";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { attempt, request } from "#src/routes/(app)/errors.ts";
  import { statusLabel, statusTone } from "#src/routes/(app)/labels.ts";

  interface Integration {
    id: string;
    lastError: string | null;
    lastSyncedAt: string | null;
    provider: string;
    scopes: string[];
    status: string;
  }

  interface Provider {
    configured: boolean;
    provider: { category: string; description: string; name: string; slug: string };
  }

  let disconnectOpen = $state(false);
  let disconnectId = $state("");

  const integrationsQuery = createQuery(() => ({
    queryFn: () => request<{ integrations: Integration[] }>("/api/integrations", integrations_load_failed()),
    queryKey: ["integrations"],
  }));

  const providersQuery = createQuery(() => ({
    queryFn: () => request<{ providers: Provider[] }>("/api/integrations/providers", integrations_providers_failed()),
    queryKey: ["integration-providers"],
  }));

  const connectMutation = createMutation(() => ({
    mutationFn: (provider: string) =>
      request<{ url: string }>(`/api/integrations/connect/${provider}`, integrations_connect_failed(), "POST"),
    onSuccess: (data) => {
      window.location.href = data.url;
    },
  }));

  const refreshMutation = createMutation(() => ({
    mutationFn: (id: string) =>
      request(`/api/integrations/${id}/refresh`, integrations_refresh_failed(), "POST"),
    onSuccess: () => integrationsQuery.refetch(),
  }));

  const mutationError = $derived(connectMutation.error?.message ?? refreshMutation.error?.message);
  const byCategory = $derived(
    Object.entries(Object.groupBy(providersQuery.data?.providers ?? [], (p) => p.provider.category)),
  );

  function disconnect() {
    return attempt(async () => {
      await request(`/api/integrations/${disconnectId}`, integrations_disconnect_failed(), "DELETE");
      await integrationsQuery.refetch();
    }, integrations_disconnect_failed());
  }

  function isConnected(slug: string) {
    return integrationsQuery.data?.integrations.some((i) => i.provider === slug) ?? false;
  }
</script>

<ConfirmAction
  bind:open={disconnectOpen}
  title={integrations_disconnect_title()}
  description={integrations_disconnect_body()}
  confirmLabel={integrations_disconnect()}
  onConfirm={disconnect}
/>

<AppPage>
  <div class="flex flex-col gap-6">
    <AppPageHeader title={nav_app_integrations()} description={integrations_description()} />

    {#if mutationError}
      <Notice tone="destructive" title={mutationError} />
    {/if}

    {#if providersQuery.isPending}
      <Skeleton shape="table-rows" rows={3} />
    {:else if providersQuery.error}
      <ErrorState
        size="compact"
        title={integrations_providers_failed()}
        retry
        onRetry={() => void providersQuery.refetch()}
      />
    {:else}
      {#each byCategory as [category, providers] (category)}
        <section class="flex flex-col gap-3">
          <h2 class="text-lg font-medium">{category}</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            {#each providers ?? [] as { configured, provider } (provider.slug)}
              {const connected = $derived(isConnected(provider.slug))}
              <Card.Root>
                <Card.Header>
                  <Card.Title>{provider.name}</Card.Title>
                  <Card.Description>{provider.description}</Card.Description>
                </Card.Header>
                <Card.Content>
                  {#if connected}
                    <Tag tone="success">{integrations_connected()}</Tag>
                  {:else if !configured}
                    <span class="text-sm text-muted-foreground">{integrations_not_configured()}</span>
                  {:else}
                    <Button size="sm" onclick={() => connectMutation.mutate(provider.slug)} disabled={connectMutation.isPending}>
                      {integrations_connect()}
                    </Button>
                  {/if}
                </Card.Content>
              </Card.Root>
            {/each}
          </div>
        </section>
      {/each}
    {/if}

    {#if integrationsQuery.isPending}
      <Skeleton shape="table-rows" rows={2} />
    {:else if integrationsQuery.error}
      <ErrorState
        size="compact"
        title={integrations_load_failed()}
        retry
        onRetry={() => void integrationsQuery.refetch()}
      />
    {:else if integrationsQuery.data && integrationsQuery.data.integrations.length > 0}
      <h2 class="text-lg font-medium">{integrations_active_title()}</h2>
      <AppTableFrame>
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>{integrations_provider()}</Table.Head>
              <Table.Head>{common_status()}</Table.Head>
              <Table.Head>{api_keys_scopes()}</Table.Head>
              <Table.Head>{integrations_last_synced()}</Table.Head>
              <Table.Head class="text-end">{common_actions()}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each integrationsQuery.data.integrations as integration (integration.id)}
              <Table.Row>
                <Table.Cell>
                  <span class="block font-medium">{integration.provider}</span>
                  {#if integration.lastError}
                    <span class="block text-sm text-destructive">{integration.lastError}</span>
                  {/if}
                </Table.Cell>
                <Table.Cell><Tag tone={statusTone(integration.status)}>{statusLabel(integration.status)}</Tag></Table.Cell>
                <Table.Cell><bdi dir="ltr">{integration.scopes.join(", ")}</bdi></Table.Cell>
                <Table.Cell>{integration.lastSyncedAt ? formatDate(integration.lastSyncedAt) : common_never()}</Table.Cell>
                <Table.Cell class="text-end">
                  <Button size="sm" variant="ghost" onclick={() => refreshMutation.mutate(integration.id)} disabled={refreshMutation.isPending}>
                    {integrations_refresh()}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onclick={() => {
                      disconnectId = integration.id;
                      disconnectOpen = true;
                    }}
                  >
                    {integrations_disconnect()}
                  </Button>
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </AppTableFrame>
    {/if}
  </div>
</AppPage>
