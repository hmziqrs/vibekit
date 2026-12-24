<script lang="ts">
  import { admin_common_actions } from "#lib/paraglide/messages/admin_common_actions.js";
  import { admin_common_all } from "#lib/paraglide/messages/admin_common_all.js";
  import { admin_common_cancel } from "#lib/paraglide/messages/admin_common_cancel.js";
  import { admin_common_creating } from "#lib/paraglide/messages/admin_common_creating.js";
  import { admin_common_delete } from "#lib/paraglide/messages/admin_common_delete.js";
  import { admin_common_description } from "#lib/paraglide/messages/admin_common_description.js";
  import { admin_common_edit } from "#lib/paraglide/messages/admin_common_edit.js";
  import { admin_common_save } from "#lib/paraglide/messages/admin_common_save.js";
  import { admin_common_status } from "#lib/paraglide/messages/admin_common_status.js";
  import { admin_common_updated } from "#lib/paraglide/messages/admin_common_updated.js";
  import { admin_flags_all_environments } from "#lib/paraglide/messages/admin_flags_all_environments.js";
  import { admin_flags_create } from "#lib/paraglide/messages/admin_flags_create.js";
  import { admin_flags_create_failed } from "#lib/paraglide/messages/admin_flags_create_failed.js";
  import { admin_flags_delete_body } from "#lib/paraglide/messages/admin_flags_delete_body.js";
  import { admin_flags_delete_failed } from "#lib/paraglide/messages/admin_flags_delete_failed.js";
  import { admin_flags_delete_title } from "#lib/paraglide/messages/admin_flags_delete_title.js";
  import { admin_flags_description_label } from "#lib/paraglide/messages/admin_flags_description_label.js";
  import { admin_flags_development } from "#lib/paraglide/messages/admin_flags_development.js";
  import { admin_flags_disable } from "#lib/paraglide/messages/admin_flags_disable.js";
  import { admin_flags_disabled } from "#lib/paraglide/messages/admin_flags_disabled.js";
  import { admin_flags_empty } from "#lib/paraglide/messages/admin_flags_empty.js";
  import { admin_flags_enable } from "#lib/paraglide/messages/admin_flags_enable.js";
  import { admin_flags_enabled } from "#lib/paraglide/messages/admin_flags_enabled.js";
  import { admin_flags_flag } from "#lib/paraglide/messages/admin_flags_flag.js";
  import { admin_flags_key_label } from "#lib/paraglide/messages/admin_flags_key_label.js";
  import { admin_flags_kill } from "#lib/paraglide/messages/admin_flags_kill.js";
  import { admin_flags_kill_body } from "#lib/paraglide/messages/admin_flags_kill_body.js";
  import { admin_flags_kill_failed } from "#lib/paraglide/messages/admin_flags_kill_failed.js";
  import { admin_flags_kill_hint } from "#lib/paraglide/messages/admin_flags_kill_hint.js";
  import { admin_flags_kill_switch } from "#lib/paraglide/messages/admin_flags_kill_switch.js";
  import { admin_flags_kill_title } from "#lib/paraglide/messages/admin_flags_kill_title.js";
  import { admin_flags_load_failed } from "#lib/paraglide/messages/admin_flags_load_failed.js";
  import { admin_flags_name_label } from "#lib/paraglide/messages/admin_flags_name_label.js";
  import { admin_flags_name_required } from "#lib/paraglide/messages/admin_flags_name_required.js";
  import { admin_flags_new } from "#lib/paraglide/messages/admin_flags_new.js";
  import { admin_flags_production } from "#lib/paraglide/messages/admin_flags_production.js";
  import { admin_flags_rollout } from "#lib/paraglide/messages/admin_flags_rollout.js";
  import { admin_flags_rollout_label } from "#lib/paraglide/messages/admin_flags_rollout_label.js";
  import { admin_flags_rollout_range } from "#lib/paraglide/messages/admin_flags_rollout_range.js";
  import { admin_flags_staging } from "#lib/paraglide/messages/admin_flags_staging.js";
  import { admin_flags_subtitle } from "#lib/paraglide/messages/admin_flags_subtitle.js";
  import { admin_flags_title } from "#lib/paraglide/messages/admin_flags_title.js";
  import { admin_flags_toggle_failed } from "#lib/paraglide/messages/admin_flags_toggle_failed.js";
  import { admin_flags_update_failed } from "#lib/paraglide/messages/admin_flags_update_failed.js";
  import { admin_settings_environment } from "#lib/paraglide/messages/admin_settings_environment.js";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Card from "@hmziqrs/brand-svelte/ui/card";
  import { Checkbox } from "@hmziqrs/brand-svelte/ui/checkbox";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { Label } from "@hmziqrs/brand-svelte/ui/label";
  import { Progress } from "@hmziqrs/brand-svelte/ui/progress";
  import { createQuery } from "@tanstack/svelte-query";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { attempt, confirmed, getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import SelectField from "#src/routes/(admin)/_admin/select-field.svelte";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";
  import TextField from "#src/routes/(admin)/_admin/text-field.svelte";

  interface Flag {
    id: string;
    key: string;
    name: string;
    description: string | null;
    enabled: boolean;
    killSwitch: boolean;
    rolloutPercentage: number;
    environment: string | null;
    updatedAt: number | string;
  }

  const KEY_EXAMPLE = "new-dashboard";

  const EMPTY = {
    description: "",
    enabled: false,
    environment: "",
    key: "",
    killSwitch: false,
    name: "",
    rolloutPercentage: 0,
  };

  let showCreate = $state(false);
  let draft = $state({ ...EMPTY });
  let creating = $state(false);
  let edit = $state<{ key: string; name: string; description: string; rollout: number; environment: string } | null>(null);
  let error = $state("");
  let target = $state("");
  let showDelete = $state(false);
  let showKill = $state(false);

  const flagsQuery = createQuery(() => ({
    queryFn: async () => {
      const data = await getJson<{ flags: Omit<Flag, "id">[] }>("/api/admin/feature-flags", admin_flags_load_failed());
      return data.flags.map((flag): Flag => ({ ...flag, id: flag.key }));
    },
    queryKey: ["admin", "feature-flags"],
  }));

  const flagUrl = (key: string, suffix = "") => `/api/admin/feature-flags/${encodeURIComponent(key)}${suffix}`;

  async function run(request: () => Promise<unknown>) {
    error = await attempt(async () => {
      await request();
      await flagsQuery.refetch();
    });
    return error === "";
  }

  async function create(event: SubmitEvent) {
    event.preventDefault();
    creating = true;
    const body = {
      ...draft,
      description: draft.description || undefined,
      rolloutPercentage: Number(draft.rolloutPercentage),
      environment: draft.environment || undefined,
    };
    if (await run(() => send("/api/admin/feature-flags", "POST", admin_flags_create_failed(), body))) {
      showCreate = false;
      draft = { ...EMPTY };
    }
    creating = false;
  }

  async function saveEdit() {
    if (!edit) return;
    const { key, name, description, rollout, environment } = edit;
    const body = {
      name,
      ...(description ? { description } : {}),
      rolloutPercentage: Number(rollout),
      ...(environment ? { environment } : {}),
    };
    if (await run(() => send(flagUrl(key), "PATCH", admin_flags_update_failed(), body))) edit = null;
  }

  function startEdit(flag: Flag) {
    edit = {
      key: flag.key,
      name: flag.name,
      description: flag.description ?? "",
      rollout: flag.rolloutPercentage,
      environment: flag.environment ?? "",
    };
  }

  function toggle(flag: Flag) {
    return run(() =>
      send(flagUrl(flag.key, "/toggle"), "POST", admin_flags_toggle_failed(), { enabled: !flag.enabled }),
    );
  }

  function confirmRequest(request: () => Promise<unknown>) {
    return confirmed(async () => {
      await request();
      await flagsQuery.refetch();
    });
  }

  const deleteFlag = () => confirmRequest(() => send(flagUrl(target), "DELETE", admin_flags_delete_failed()));
  const killFlag = () =>
    confirmRequest(() => send(flagUrl(target, "/kill-switch"), "POST", admin_flags_kill_failed()));

  function statusOf(flag: Flag) {
    if (flag.killSwitch) return { status: "error", label: admin_flags_kill_switch() };
    if (flag.enabled) return { status: "active", label: admin_flags_enabled() };
    return { status: "disabled", label: admin_flags_disabled() };
  }

  const environments = $derived([
    { value: "", label: admin_flags_all_environments() },
    { value: "development", label: admin_flags_development() },
    { value: "staging", label: admin_flags_staging() },
    { value: "production", label: admin_flags_production() },
  ]);

  const columns = $derived([
    { key: "flag", label: admin_flags_flag() },
    { key: "status", label: admin_common_status() },
    { key: "rollout", label: admin_flags_rollout() },
    { key: "environment", label: admin_settings_environment() },
    { key: "updated", label: admin_common_updated() },
    { key: "actions", label: admin_common_actions(), end: true },
  ]);
</script>

<ConfirmAction
  bind:open={showDelete}
  title={admin_flags_delete_title()}
  description={admin_flags_delete_body()}
  confirmLabel={admin_common_delete()}
  onConfirm={deleteFlag}
/>
<ConfirmAction
  bind:open={showKill}
  title={admin_flags_kill_title()}
  description={admin_flags_kill_body()}
  confirmLabel={admin_flags_kill()}
  onConfirm={killFlag}
/>

{#snippet cell(flag: Flag, column: string)}
  {#if column === "flag"}
    {#if edit?.key === flag.key}
      <div class="flex flex-col gap-2">
        <Input aria-label={admin_flags_name_label()} bind:value={edit.name} />
        <Input
          aria-label={admin_flags_description_label()}
          placeholder={admin_common_description()}
          bind:value={edit.description}
        />
      </div>
    {:else}
      <p class="font-medium">{flag.name}</p>
      <code dir="ltr" class="text-muted-foreground text-xs">{flag.key}</code>
    {/if}
  {:else if column === "status"}
    <StatusTag {...statusOf(flag)} />
  {:else if column === "rollout"}
    {#if edit?.key === flag.key}
      <Input class="w-24" type="number" min="0" max="100" aria-label={admin_flags_rollout_label()} bind:value={edit.rollout} />
    {:else}
      <div class="flex items-center gap-2">
        <Progress class="w-16" value={flag.rolloutPercentage} aria-label={admin_flags_rollout_label()} />
        <span class="text-muted-foreground text-xs">{flag.rolloutPercentage}%</span>
      </div>
    {/if}
  {:else if column === "environment"}
    {#if edit?.key === flag.key}
      <SelectField
        label={admin_settings_environment()}
        hideLabel
        value={edit.environment}
        options={environments}
        onChange={(value) => edit && (edit.environment = value)}
      />
    {:else}
      <span class="text-muted-foreground">{flag.environment ?? admin_common_all()}</span>
    {/if}
  {:else if column === "updated"}
    <span class="text-muted-foreground">{formatDate(flag.updatedAt)}</span>
  {:else}
    <div class="flex justify-end gap-2">
      {#if edit?.key === flag.key}
        <Button size="xs" onclick={saveEdit}>{admin_common_save()}</Button>
        <Button size="xs" variant="outline" onclick={() => (edit = null)}>{admin_common_cancel()}</Button>
      {:else}
        <Button size="xs" variant="outline" onclick={() => toggle(flag)}>
          {flag.enabled ? admin_flags_disable() : admin_flags_enable()}
        </Button>
        <Button size="xs" variant="outline" onclick={() => startEdit(flag)}>{admin_common_edit()}</Button>
        <Button
          size="xs"
          variant="outline"
          title={admin_flags_kill_hint()}
          onclick={() => {
            target = flag.key;
            showKill = true;
          }}
        >
          {admin_flags_kill()}
        </Button>
        <Button
          size="xs"
          variant="destructive"
          onclick={() => {
            target = flag.key;
            showDelete = true;
          }}
        >
          {admin_common_delete()}
        </Button>
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet headerActions()}
  <Button onclick={() => (showCreate = !showCreate)}>
    {showCreate ? admin_common_cancel() : admin_flags_create()}
  </Button>
{/snippet}

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_flags_title()} description={admin_flags_subtitle()} actions={headerActions} />
    {#if error}
      <Notice tone="destructive" title={error} />
    {/if}
    {#if showCreate}
      <Card.Root>
        <Card.Header>
          <Card.Title>{admin_flags_new()}</Card.Title>
        </Card.Header>
        <Card.Content>
          <form onsubmit={create} class="grid gap-4 md:grid-cols-2">
            <TextField id="flag-key" label={admin_flags_key_label()} placeholder={KEY_EXAMPLE} bind:value={draft.key} />
            <TextField id="flag-name" label={admin_flags_name_required()} bind:value={draft.name} />
            <div class="md:col-span-2">
              <TextField id="flag-description" label={admin_common_description()} bind:value={draft.description} />
            </div>
            <SelectField
              label={admin_settings_environment()}
              value={draft.environment}
              options={environments}
              onChange={(value) => (draft.environment = value)}
            />
            <TextField
              id="flag-rollout"
              label={admin_flags_rollout_range()}
              type="number"
              min="0"
              max="100"
              bind:value={draft.rolloutPercentage}
            />
            <div class="flex items-center gap-2">
              <Checkbox id="flag-enabled" bind:checked={draft.enabled} />
              <Label for="flag-enabled">{admin_flags_enabled()}</Label>
            </div>
            <Button type="submit" class="justify-self-start" disabled={creating || !draft.key || !draft.name}>
              {creating ? admin_common_creating() : admin_flags_create()}
            </Button>
          </form>
        </Card.Content>
      </Card.Root>
    {/if}
    <ListTable
      {columns}
      {cell}
      rows={flagsQuery.data ?? []}
      status={flagsQuery.status}
      errorTitle={admin_flags_load_failed()}
      onRetry={() => flagsQuery.refetch()}
      emptyText={admin_flags_empty()}
    />
  </div>
</AppPage>
