<script lang="ts">
  import { admin_announcements_create_failed } from "#lib/paraglide/messages/admin_announcements_create_failed.js";
  import { admin_announcements_created } from "#lib/paraglide/messages/admin_announcements_created.js";
  import { admin_announcements_critical } from "#lib/paraglide/messages/admin_announcements_critical.js";
  import { admin_announcements_delete_body } from "#lib/paraglide/messages/admin_announcements_delete_body.js";
  import { admin_announcements_delete_failed } from "#lib/paraglide/messages/admin_announcements_delete_failed.js";
  import { admin_announcements_delete_title } from "#lib/paraglide/messages/admin_announcements_delete_title.js";
  import { admin_announcements_empty } from "#lib/paraglide/messages/admin_announcements_empty.js";
  import { admin_announcements_ends } from "#lib/paraglide/messages/admin_announcements_ends.js";
  import { admin_announcements_ends_at } from "#lib/paraglide/messages/admin_announcements_ends_at.js";
  import { admin_announcements_inactive } from "#lib/paraglide/messages/admin_announcements_inactive.js";
  import { admin_announcements_info } from "#lib/paraglide/messages/admin_announcements_info.js";
  import { admin_announcements_load_failed } from "#lib/paraglide/messages/admin_announcements_load_failed.js";
  import { admin_announcements_message } from "#lib/paraglide/messages/admin_announcements_message.js";
  import { admin_announcements_message_placeholder } from "#lib/paraglide/messages/admin_announcements_message_placeholder.js";
  import { admin_announcements_new } from "#lib/paraglide/messages/admin_announcements_new.js";
  import { admin_announcements_starts } from "#lib/paraglide/messages/admin_announcements_starts.js";
  import { admin_announcements_starts_at } from "#lib/paraglide/messages/admin_announcements_starts_at.js";
  import { admin_announcements_title } from "#lib/paraglide/messages/admin_announcements_title.js";
  import { admin_announcements_update_failed } from "#lib/paraglide/messages/admin_announcements_update_failed.js";
  import { admin_announcements_warning } from "#lib/paraglide/messages/admin_announcements_warning.js";
  import { admin_common_active } from "#lib/paraglide/messages/admin_common_active.js";
  import { admin_common_cancel } from "#lib/paraglide/messages/admin_common_cancel.js";
  import { admin_common_create } from "#lib/paraglide/messages/admin_common_create.js";
  import { admin_common_creating } from "#lib/paraglide/messages/admin_common_creating.js";
  import { admin_common_deactivate } from "#lib/paraglide/messages/admin_common_deactivate.js";
  import { admin_common_delete } from "#lib/paraglide/messages/admin_common_delete.js";
  import { admin_reports_type } from "#lib/paraglide/messages/admin_reports_type.js";
  import { admin_users_activate } from "#lib/paraglide/messages/admin_users_activate.js";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Card from "@hmziqrs/brand-svelte/ui/card";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import { createQuery } from "@tanstack/svelte-query";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { attempt, confirmed, getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import SelectField from "#src/routes/(admin)/_admin/select-field.svelte";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";
  import TextField from "#src/routes/(admin)/_admin/text-field.svelte";

  interface Row {
    createdAt: string;
    endsAt: string | null;
    id: string;
    isActive: boolean;
    message: string;
    startsAt: string | null;
    type: "critical" | "info" | "warning";
  }

  const EMPTY = { message: "", type: "info", startsAt: "", endsAt: "" };

  let formOpen = $state(false);
  let form = $state({ ...EMPTY });
  let creating = $state(false);
  let togglingId = $state("");
  let deletingId = $state("");
  let showDelete = $state(false);
  let error = $state("");

  const query = createQuery(() => ({
    queryFn: () =>
      getJson<{ announcements: Row[] }>("/api/admin/announcements", admin_announcements_load_failed()),
    queryKey: ["admin", "announcements"],
    retry: 1,
  }));

  function closeForm() {
    formOpen = false;
    form = { ...EMPTY };
  }

  async function create(event: SubmitEvent) {
    event.preventDefault();
    creating = true;
    error = await attempt(async () => {
      await send("/api/admin/announcements", "POST", admin_announcements_create_failed(), {
        isActive: true,
        message: form.message,
        type: form.type,
        ...(form.startsAt ? { startsAt: new Date(form.startsAt).toISOString() } : {}),
        ...(form.endsAt ? { endsAt: new Date(form.endsAt).toISOString() } : {}),
      });
      closeForm();
      await query.refetch();
    });
    creating = false;
  }

  async function toggle(row: Row) {
    togglingId = row.id;
    error = await attempt(async () => {
      await send(`/api/admin/announcements/${row.id}`, "PATCH", admin_announcements_update_failed(), {
        isActive: !row.isActive,
      });
      await query.refetch();
    });
    togglingId = "";
  }

  function remove() {
    return confirmed(async () => {
      await send(`/api/admin/announcements/${deletingId}`, "DELETE", admin_announcements_delete_failed());
      await query.refetch();
    });
  }

  const typeLabels = { critical: admin_announcements_critical, info: admin_announcements_info, warning: admin_announcements_warning };

  const typeOptions = $derived(Object.entries(typeLabels).toReversed().map(([value, label]) => ({ value, label: label() })));
</script>

<div class="flex items-center justify-between gap-3">
  <h2 class="text-lg font-semibold">{admin_announcements_title()}</h2>
  <Button onclick={() => (formOpen = true)}>{admin_announcements_new()}</Button>
</div>
{#if error}
  <Notice tone="destructive" title={error} />
{/if}
{#if formOpen}
  <Card.Root>
    <Card.Content>
      <form onsubmit={create} class="flex flex-col gap-4">
        <TextField
          label={admin_announcements_message()}
          placeholder={admin_announcements_message_placeholder()}
          multiline
          maxlength={500}
          bind:value={form.message}
        />
        <div class="flex flex-wrap items-end gap-3">
          <SelectField
            label={admin_reports_type()}
            value={form.type}
            options={typeOptions}
            onChange={(value) => (form.type = value)}
          />
          <TextField label={admin_announcements_starts_at()} type="datetime-local" bind:value={form.startsAt} />
          <TextField label={admin_announcements_ends_at()} type="datetime-local" bind:value={form.endsAt} />
          <Button type="submit" disabled={creating || !form.message.trim()}>
            {creating ? admin_common_creating() : admin_common_create()}
          </Button>
          <Button variant="outline" onclick={closeForm}>{admin_common_cancel()}</Button>
        </div>
      </form>
    </Card.Content>
  </Card.Root>
{/if}

{#if query.isPending}
  <Skeleton shape="table" rows={3} />
{:else if query.isError}
  <ErrorState size="section" title={admin_announcements_load_failed()} retry onRetry={() => void query.refetch()} />
{:else if query.data.announcements.length === 0}
  <EmptyState size="inline" title={admin_announcements_empty()} />
{:else}
  <div class="flex flex-col gap-3">
    {#each query.data.announcements as row (row.id)}
      <Card.Root>
        <Card.Content class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex min-w-0 flex-col gap-2">
            <div class="flex gap-2">
              <StatusTag status={row.type} label={typeLabels[row.type]()} />
              <StatusTag
                status={row.isActive ? "active" : "inactive"}
                label={row.isActive ? admin_common_active() : admin_announcements_inactive()}
              />
            </div>
            <p class="text-sm">{row.message}</p>
            <p class="text-muted-foreground flex flex-wrap gap-3 text-xs">
              <span>{admin_announcements_created({ date: formatDate(row.createdAt) })}</span>
              {#if row.startsAt}
                <span>{admin_announcements_starts({ date: formatDate(row.startsAt) })}</span>
              {/if}
              {#if row.endsAt}
                <span>{admin_announcements_ends({ date: formatDate(row.endsAt) })}</span>
              {/if}
            </p>
          </div>
          <div class="flex gap-2">
            <Button variant="outline" size="xs" disabled={togglingId === row.id} onclick={() => toggle(row)}>
              {row.isActive ? admin_common_deactivate() : admin_users_activate()}
            </Button>
            <Button
              variant="destructive"
              size="xs"
              onclick={() => {
                deletingId = row.id;
                showDelete = true;
              }}
            >
              {admin_common_delete()}
            </Button>
          </div>
        </Card.Content>
      </Card.Root>
    {/each}
  </div>
{/if}

<ConfirmAction
  bind:open={showDelete}
  title={admin_announcements_delete_title()}
  description={admin_announcements_delete_body()}
  confirmLabel={admin_common_delete()}
  onConfirm={remove}
/>
