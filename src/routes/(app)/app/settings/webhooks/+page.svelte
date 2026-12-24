<script lang="ts">
  import { common_actions } from "#lib/paraglide/messages/common_actions.js";
  import { common_cancel } from "#lib/paraglide/messages/common_cancel.js";
  import { common_created_on } from "#lib/paraglide/messages/common_created_on.js";
  import { common_delete } from "#lib/paraglide/messages/common_delete.js";
  import { common_description } from "#lib/paraglide/messages/common_description.js";
  import { common_dismiss } from "#lib/paraglide/messages/common_dismiss.js";
  import { common_invalid_input } from "#lib/paraglide/messages/common_invalid_input.js";
  import { items_description_placeholder } from "#lib/paraglide/messages/items_description_placeholder.js";
  import { nav_admin_blog } from "#lib/paraglide/messages/nav_admin_blog.js";
  import { nav_admin_comments } from "#lib/paraglide/messages/nav_admin_comments.js";
  import { nav_admin_users } from "#lib/paraglide/messages/nav_admin_users.js";
  import { nav_app_api_keys } from "#lib/paraglide/messages/nav_app_api_keys.js";
  import { nav_app_items } from "#lib/paraglide/messages/nav_app_items.js";
  import { nav_app_organizations } from "#lib/paraglide/messages/nav_app_organizations.js";
  import { nav_app_webhooks } from "#lib/paraglide/messages/nav_app_webhooks.js";
  import { status_active } from "#lib/paraglide/messages/status_active.js";
  import { status_paused } from "#lib/paraglide/messages/status_paused.js";
  import { teams_title } from "#lib/paraglide/messages/teams_title.js";
  import { webhooks_add } from "#lib/paraglide/messages/webhooks_add.js";
  import { webhooks_all_events } from "#lib/paraglide/messages/webhooks_all_events.js";
  import { webhooks_attempts } from "#lib/paraglide/messages/webhooks_attempts.js";
  import { webhooks_clear } from "#lib/paraglide/messages/webhooks_clear.js";
  import { webhooks_create } from "#lib/paraglide/messages/webhooks_create.js";
  import { webhooks_create_failed } from "#lib/paraglide/messages/webhooks_create_failed.js";
  import { webhooks_created_title } from "#lib/paraglide/messages/webhooks_created_title.js";
  import { webhooks_delete_body } from "#lib/paraglide/messages/webhooks_delete_body.js";
  import { webhooks_delete_failed } from "#lib/paraglide/messages/webhooks_delete_failed.js";
  import { webhooks_delete_title } from "#lib/paraglide/messages/webhooks_delete_title.js";
  import { webhooks_deliveries } from "#lib/paraglide/messages/webhooks_deliveries.js";
  import { webhooks_deliveries_failed } from "#lib/paraglide/messages/webhooks_deliveries_failed.js";
  import { webhooks_description } from "#lib/paraglide/messages/webhooks_description.js";
  import { webhooks_empty } from "#lib/paraglide/messages/webhooks_empty.js";
  import { webhooks_endpoint } from "#lib/paraglide/messages/webhooks_endpoint.js";
  import { webhooks_events } from "#lib/paraglide/messages/webhooks_events.js";
  import { webhooks_group_announcements } from "#lib/paraglide/messages/webhooks_group_announcements.js";
  import { webhooks_history_title } from "#lib/paraglide/messages/webhooks_history_title.js";
  import { webhooks_load_failed } from "#lib/paraglide/messages/webhooks_load_failed.js";
  import { webhooks_more } from "#lib/paraglide/messages/webhooks_more.js";
  import { webhooks_new_title } from "#lib/paraglide/messages/webhooks_new_title.js";
  import { webhooks_no_deliveries } from "#lib/paraglide/messages/webhooks_no_deliveries.js";
  import { webhooks_secret_hint } from "#lib/paraglide/messages/webhooks_secret_hint.js";
  import { webhooks_select_all } from "#lib/paraglide/messages/webhooks_select_all.js";
  import { webhooks_test } from "#lib/paraglide/messages/webhooks_test.js";
  import { webhooks_test_failed } from "#lib/paraglide/messages/webhooks_test_failed.js";
  import { webhooks_test_result } from "#lib/paraglide/messages/webhooks_test_result.js";
  import { webhooks_url_label } from "#lib/paraglide/messages/webhooks_url_label.js";
  import { webhooks_url_placeholder } from "#lib/paraglide/messages/webhooks_url_placeholder.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import * as Table from "@hmziqrs/brand-svelte/ui/table";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import FieldRow from "@hmziqrs/brand-svelte/blocks/app/settings/field-row.svelte";
  import { Checkbox } from "@hmziqrs/brand-svelte/ui/checkbox";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import { notify } from "@hmziqrs/brand-svelte/blocks/app/actions/notify.js";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import AppTableFrame from "@hmziqrs/brand-svelte/blocks/app/table/app-table-frame.svelte";
  import { createQuery } from "@tanstack/svelte-query";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { createWebhookEndpointSchema } from "#lib/validators/webhook.ts";
  import { attempt, errorText, request } from "#src/routes/(app)/errors.ts";
  import { statusLabel, statusTone } from "#src/routes/(app)/labels.ts";

  interface WebhookEndpoint {
    active: boolean;
    createdAt: string;
    description: string | null;
    events: string[];
    id: string;
    url: string;
  }

  interface Delivery {
    attemptCount: number;
    createdAt: string;
    eventType: string;
    id: string;
    statusCode: number | null;
    status: string;
  }

  const SHOWN_EVENTS = 5;
  const eventGroups = $derived([
    {
      events: ["blog.create", "blog.update", "blog.delete", "blog.publish", "blog.unpublish", "blog.archive", "blog.restore"],
      label: nav_admin_blog(),
    },
    { events: ["item.create", "item.update", "item.delete"], label: nav_app_items() },
    { events: ["comment.create", "comment.delete", "comment.moderate"], label: nav_admin_comments() },
    {
      events: ["organization.create", "organization.update", "organization.delete", "organization.invite"],
      label: nav_app_organizations(),
    },
    { events: ["team.create", "team.update", "team.delete"], label: teams_title() },
    { events: ["user.update", "user.ban", "user.unban"], label: nav_admin_users() },
    { events: ["api_key.created", "api_key.updated", "api_key.rotated", "api_key.revoked"], label: nav_app_api_keys() },
    { events: ["announcement.create", "announcement.update", "announcement.delete"], label: webhooks_group_announcements() },
  ]);

  let showCreateForm = $state(false);
  let newUrl = $state("");
  let newDescription = $state("");
  let selectedEvents = $state<string[]>([]);
  let newSecret = $state<string | null>(null);
  let selectedEndpointId = $state<string | null>(null);
  let error = $state("");
  let testLoading = $state(false);
  let creating = $state(false);
  let deleteOpen = $state(false);
  let deleteId = $state("");

  const endpointsQuery = createQuery(() => ({
    queryFn: () => request<{ endpoints: WebhookEndpoint[] }>("/api/webhooks", webhooks_load_failed()),
    queryKey: ["webhooks"],
    retry: 1,
  }));

  const deliveriesQuery = createQuery(() => ({
    enabled: Boolean(selectedEndpointId),
    queryFn: () =>
      request<{ deliveries: Delivery[] }>(
        `/api/webhooks/${selectedEndpointId}/deliveries`,
        webhooks_deliveries_failed(),
      ),
    queryKey: ["webhooks", selectedEndpointId, "deliveries"],
    retry: 1,
  }));

  function toggleEvent(event: string) {
    selectedEvents = selectedEvents.includes(event)
      ? selectedEvents.filter((e) => e !== event)
      : [...selectedEvents, event];
  }

  function toggleGroup(events: string[]) {
    const allSelected = events.every((e) => selectedEvents.includes(e));
    selectedEvents = allSelected
      ? selectedEvents.filter((e) => !events.includes(e))
      : [...new Set([...selectedEvents, ...events])];
  }

  function selectAll() {
    selectedEvents = eventGroups.flatMap((g) => g.events);
  }

  async function createEndpoint(event: SubmitEvent) {
    event.preventDefault();
    if (creating) return;
    error = "";
    const parsed = createWebhookEndpointSchema.safeParse({
      description: newDescription || undefined,
      events: selectedEvents,
      url: newUrl,
    });
    if (!parsed.success) {
      error = parsed.error.issues[0]?.message ?? common_invalid_input();
      return;
    }
    creating = true;
    try {
      const result = await request<{ secret: string }>("/api/webhooks", webhooks_create_failed(), "POST", parsed.data);
      newSecret = result.secret;
      newUrl = "";
      newDescription = "";
      selectedEvents = [];
      showCreateForm = false;
      await endpointsQuery.refetch();
    } catch (caught) {
      error = errorText(caught, webhooks_create_failed());
    } finally {
      creating = false;
    }
  }

  function deleteEndpoint() {
    return attempt(async () => {
      await request(`/api/webhooks/${deleteId}`, webhooks_delete_failed(), "DELETE");
      if (selectedEndpointId === deleteId) selectedEndpointId = null;
      await endpointsQuery.refetch();
    }, webhooks_delete_failed());
  }

  async function testEndpoint(id: string) {
    testLoading = true;
    try {
      const result = await request<{ status: string }>(`/api/webhooks/${id}/test`, webhooks_test_failed(), "POST");
      notify.success(webhooks_test_result({ status: statusLabel(result.status) }));
    } catch (caught) {
      notify.error(errorText(caught, webhooks_test_failed()));
    } finally {
      testLoading = false;
    }
  }

  function formatDateTime(date: string): string {
    return formatDate(date, { day: "numeric", hour: "2-digit", minute: "2-digit", month: "numeric", year: "numeric" });
  }
</script>

<ConfirmAction
  bind:open={deleteOpen}
  title={webhooks_delete_title()}
  description={webhooks_delete_body()}
  confirmLabel={common_delete()}
  onConfirm={deleteEndpoint}
/>

<AppPage>
  <div class="flex flex-col gap-6">
    {#snippet actions()}
      <Button onclick={() => (showCreateForm = !showCreateForm)}>
        {showCreateForm ? common_cancel() : webhooks_add()}
      </Button>
    {/snippet}
    <AppPageHeader title={nav_app_webhooks()} description={webhooks_description()} {actions} />

    {#if newSecret}
      <Notice tone="success" title={webhooks_created_title()}>
        <p class="text-sm">{webhooks_secret_hint()}</p>
        <code class="mt-2 block break-all" dir="ltr">{newSecret}</code>
        {#snippet actions()}
          <Button size="sm" variant="ghost" onclick={() => (newSecret = null)}>{common_dismiss()}</Button>
        {/snippet}
      </Notice>
    {/if}

    {#if error}
      <Notice tone="destructive" title={error} />
    {/if}

    {#if showCreateForm}
      <SettingsSection title={webhooks_new_title()}>
        <div class="p-4">
          <form onsubmit={createEndpoint} class="flex flex-col gap-4">
            <FieldRow for="webhook-url" label={webhooks_url_label()}>
              {#snippet control()}
                <Input id="webhook-url" type="url" bind:value={newUrl} placeholder={webhooks_url_placeholder()} />
              {/snippet}
            </FieldRow>
            <FieldRow for="webhook-description" label={common_description()}>
              {#snippet control()}
                <Input id="webhook-description" bind:value={newDescription} placeholder={items_description_placeholder()} />
              {/snippet}
            </FieldRow>
            <fieldset class="flex flex-col gap-3">
              <legend class="text-sm font-medium">{webhooks_events()}</legend>
              <div class="flex gap-2">
                <Button size="sm" variant="ghost" onclick={selectAll}>{webhooks_select_all()}</Button>
                <Button size="sm" variant="ghost" onclick={() => (selectedEvents = [])}>{webhooks_clear()}</Button>
              </div>
              {#each eventGroups as group (group.label)}
                <div class="flex flex-col gap-2">
                  <label class="flex items-center gap-2 text-sm font-medium">
                    <Checkbox
                      checked={group.events.every((e) => selectedEvents.includes(e))}
                      onCheckedChange={() => toggleGroup(group.events)}
                    />
                    {group.label}
                  </label>
                  <div class="flex flex-wrap gap-3 ps-6">
                    {#each group.events as event (event)}
                      <label class="flex items-center gap-2 text-sm">
                        <Checkbox checked={selectedEvents.includes(event)} onCheckedChange={() => toggleEvent(event)} />
                        <bdi dir="ltr">{event.split(".").pop()}</bdi>
                      </label>
                    {/each}
                  </div>
                </div>
              {/each}
              <label class="flex items-center gap-2 text-sm">
                <Checkbox checked={selectedEvents.includes("*")} onCheckedChange={() => toggleEvent("*")} />
                {webhooks_all_events()}
              </label>
            </fieldset>
            <div>
              <Button type="submit" disabled={creating || !newUrl || selectedEvents.length === 0}>
                {webhooks_create()}
              </Button>
            </div>
          </form>
        </div>
      </SettingsSection>
    {/if}

    {#if endpointsQuery.isPending}
      <Skeleton shape="table-rows" rows={3} />
    {:else if endpointsQuery.error}
      <ErrorState size="compact" title={webhooks_load_failed()} retry onRetry={() => void endpointsQuery.refetch()} />
    {:else if endpointsQuery.data?.endpoints.length === 0}
      <EmptyState title={webhooks_empty()} />
    {:else if endpointsQuery.data}
      <AppTableFrame>
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>{webhooks_endpoint()}</Table.Head>
              <Table.Head>{webhooks_events()}</Table.Head>
              <Table.Head class="text-end">{common_actions()}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each endpointsQuery.data.endpoints as endpoint (endpoint.id)}
              <Table.Row>
                <Table.Cell>
                  <span class="block font-medium break-all"><bdi dir="ltr">{endpoint.url}</bdi></span>
                  <Tag tone={endpoint.active ? "success" : "warning"}>
                    {endpoint.active ? status_active() : status_paused()}
                  </Tag>
                  {#if endpoint.description}
                    <span class="block text-sm text-muted-foreground">{endpoint.description}</span>
                  {/if}
                  <span class="block text-xs text-muted-foreground">
                    {common_created_on({ date: formatDateTime(endpoint.createdAt) })}
                  </span>
                </Table.Cell>
                <Table.Cell>
                  <span class="flex flex-wrap gap-1">
                    {#each endpoint.events.slice(0, SHOWN_EVENTS) as event (event)}
                      <Tag><bdi dir="ltr">{event}</bdi></Tag>
                    {/each}
                    {#if endpoint.events.length > SHOWN_EVENTS}
                      <span class="text-xs text-muted-foreground">
                        {webhooks_more({ total: endpoint.events.length - SHOWN_EVENTS })}
                      </span>
                    {/if}
                  </span>
                </Table.Cell>
                <Table.Cell class="text-end">
                  <Button size="sm" variant="ghost" onclick={() => testEndpoint(endpoint.id)} disabled={testLoading}>
                    {webhooks_test()}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-expanded={selectedEndpointId === endpoint.id}
                    onclick={() => (selectedEndpointId = selectedEndpointId === endpoint.id ? null : endpoint.id)}
                  >
                    {webhooks_deliveries()}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onclick={() => {
                      deleteId = endpoint.id;
                      deleteOpen = true;
                    }}
                  >
                    {common_delete()}
                  </Button>
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </AppTableFrame>

      {#if selectedEndpointId}
        <h2 class="text-lg font-medium">{webhooks_history_title()}</h2>
        {#if deliveriesQuery.isPending}
          <Skeleton shape="table-rows" rows={2} />
        {:else if deliveriesQuery.error}
          <ErrorState
            size="compact"
            title={webhooks_deliveries_failed()}
            retry
            onRetry={() => void deliveriesQuery.refetch()}
          />
        {:else if deliveriesQuery.data?.deliveries.length === 0}
          <EmptyState size="inline" title={webhooks_no_deliveries()} />
        {:else if deliveriesQuery.data}
          <ul class="flex flex-col divide-y divide-border rounded-card border border-border">
            {#each deliveriesQuery.data.deliveries as delivery (delivery.id)}
              <li class="flex flex-wrap items-center gap-3 p-3 text-sm">
                <Tag tone={statusTone(delivery.status)}>{statusLabel(delivery.status)}</Tag>
                <bdi dir="ltr">{delivery.eventType}</bdi>
                {#if delivery.statusCode}
                  <span>{delivery.statusCode}</span>
                {/if}
                <span class="ms-auto text-xs text-muted-foreground">
                  {formatDateTime(delivery.createdAt)} · {webhooks_attempts({ count: delivery.attemptCount })}
                </span>
              </li>
            {/each}
          </ul>
        {/if}
      {/if}
    {/if}
  </div>
</AppPage>
