<script lang="ts">
  import { admin_common_actions } from "#lib/paraglide/messages/admin_common_actions.js";
  import { admin_common_created } from "#lib/paraglide/messages/admin_common_created.js";
  import { admin_common_pending } from "#lib/paraglide/messages/admin_common_pending.js";
  import { admin_common_status } from "#lib/paraglide/messages/admin_common_status.js";
  import { admin_webhooks_all_statuses } from "#lib/paraglide/messages/admin_webhooks_all_statuses.js";
  import { admin_webhooks_attempts } from "#lib/paraglide/messages/admin_webhooks_attempts.js";
  import { admin_webhooks_empty } from "#lib/paraglide/messages/admin_webhooks_empty.js";
  import { admin_webhooks_event } from "#lib/paraglide/messages/admin_webhooks_event.js";
  import { admin_webhooks_event_filter } from "#lib/paraglide/messages/admin_webhooks_event_filter.js";
  import { admin_webhooks_event_placeholder } from "#lib/paraglide/messages/admin_webhooks_event_placeholder.js";
  import { admin_webhooks_failed } from "#lib/paraglide/messages/admin_webhooks_failed.js";
  import { admin_webhooks_http_code } from "#lib/paraglide/messages/admin_webhooks_http_code.js";
  import { admin_webhooks_load_failed } from "#lib/paraglide/messages/admin_webhooks_load_failed.js";
  import { admin_webhooks_next_retry } from "#lib/paraglide/messages/admin_webhooks_next_retry.js";
  import { admin_webhooks_refresh } from "#lib/paraglide/messages/admin_webhooks_refresh.js";
  import { admin_webhooks_retry } from "#lib/paraglide/messages/admin_webhooks_retry.js";
  import { admin_webhooks_retry_failed } from "#lib/paraglide/messages/admin_webhooks_retry_failed.js";
  import { admin_webhooks_retrying } from "#lib/paraglide/messages/admin_webhooks_retrying.js";
  import { admin_webhooks_status_filter } from "#lib/paraglide/messages/admin_webhooks_status_filter.js";
  import { admin_webhooks_subtitle } from "#lib/paraglide/messages/admin_webhooks_subtitle.js";
  import { admin_webhooks_success } from "#lib/paraglide/messages/admin_webhooks_success.js";
  import { admin_webhooks_title } from "#lib/paraglide/messages/admin_webhooks_title.js";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { createMutation, createQuery } from "@tanstack/svelte-query";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import { param, setQuery } from "#src/routes/(admin)/_admin/query.ts";
  import SelectField from "#src/routes/(admin)/_admin/select-field.svelte";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";
  import TextField from "#src/routes/(admin)/_admin/text-field.svelte";

  interface Delivery {
    attemptCount: number;
    createdAt: string;
    eventType: string;
    id: string;
    nextRetryAt: string | null;
    statusCode: number | null;
    status: string;
  }

  const statusFilter = $derived(param("status"));
  const eventTypeFilter = $derived(param("eventType"));
  let eventTypeDraft = $derived(eventTypeFilter);

  const deliveriesQuery = createQuery(() => {
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (eventTypeFilter) params.set("eventType", eventTypeFilter);
    return {
      queryFn: () =>
        getJson<{ deliveries: Delivery[] }>(`/api/admin/webhooks/deliveries?${params}`, admin_webhooks_load_failed()),
      queryKey: ["admin-webhook-deliveries", statusFilter, eventTypeFilter],
    };
  });

  const retryMutation = createMutation(() => ({
    mutationFn: (id: string) => send(`/api/admin/webhooks/${id}/retry`, "POST", admin_webhooks_retry_failed()),
    onSuccess: () => deliveriesQuery.refetch(),
  }));

  function refresh(event: SubmitEvent) {
    event.preventDefault();
    if (eventTypeDraft === eventTypeFilter) void deliveriesQuery.refetch();
    else setQuery({ eventType: eventTypeDraft });
  }

  function stamp(value: string): string {
    return formatDate(value, { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  const statusOptions = $derived([
    { value: "", label: admin_webhooks_all_statuses() },
    { value: "success", label: admin_webhooks_success() },
    { value: "failed", label: admin_webhooks_failed() },
    { value: "retrying", label: admin_webhooks_retrying() },
    { value: "pending", label: admin_common_pending() },
  ]);

  const columns = $derived([
    { key: "event", label: admin_webhooks_event() },
    { key: "status", label: admin_common_status() },
    { key: "code", label: admin_webhooks_http_code() },
    { key: "attempts", label: admin_webhooks_attempts() },
    { key: "next", label: admin_webhooks_next_retry() },
    { key: "created", label: admin_common_created() },
    { key: "actions", label: admin_common_actions(), end: true },
  ]);
</script>

{#snippet cell(row: Delivery, key: string)}
  {#if key === "event"}
    <code dir="ltr" class="text-xs">{row.eventType}</code>
  {:else if key === "status"}
    <StatusTag status={row.status} />
  {:else if key === "code"}
    {row.statusCode ?? "-"}
  {:else if key === "attempts"}
    {row.attemptCount}
  {:else if key === "next"}
    {row.nextRetryAt ? stamp(row.nextRetryAt) : "-"}
  {:else if key === "created"}
    {stamp(row.createdAt)}
  {:else if row.status !== "success"}
    <Button variant="outline" size="xs" disabled={retryMutation.isPending} onclick={() => retryMutation.mutate(row.id)}>
      {admin_webhooks_retry()}
    </Button>
  {/if}
{/snippet}

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_webhooks_title()} description={admin_webhooks_subtitle()} />
    <form onsubmit={refresh} class="flex flex-wrap items-end gap-3">
      <SelectField
        label={admin_webhooks_status_filter()}
        hideLabel
        value={statusFilter}
        options={statusOptions}
        onChange={(value) => setQuery({ status: value })}
      />
      <div class="[&_label]:sr-only">
        <TextField
          label={admin_webhooks_event_filter()}
          placeholder={admin_webhooks_event_placeholder()}
          bind:value={eventTypeDraft}
        />
      </div>
      <Button type="submit">{admin_webhooks_refresh()}</Button>
    </form>
    {#if retryMutation.isError}
      <Notice tone="destructive" title={retryMutation.error.message} />
    {/if}
    <ListTable
      {columns}
      {cell}
      rows={deliveriesQuery.data?.deliveries ?? []}
      status={deliveriesQuery.status}
      errorTitle={admin_webhooks_load_failed()}
      onRetry={() => deliveriesQuery.refetch()}
      emptyText={admin_webhooks_empty()}
    />
  </div>
</AppPage>
