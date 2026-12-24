<script lang="ts">
  import { admin_common_cancel } from "#lib/paraglide/messages/admin_common_cancel.js";
  import { admin_common_save } from "#lib/paraglide/messages/admin_common_save.js";
  import { admin_settings_blog_comments } from "#lib/paraglide/messages/admin_settings_blog_comments.js";
  import { admin_settings_config_failed } from "#lib/paraglide/messages/admin_settings_config_failed.js";
  import { admin_settings_maintenance_message } from "#lib/paraglide/messages/admin_settings_maintenance_message.js";
  import { admin_settings_registration } from "#lib/paraglide/messages/admin_settings_registration.js";
  import { admin_settings_upload_size } from "#lib/paraglide/messages/admin_settings_upload_size.js";
  import { admin_settings_value_label } from "#lib/paraglide/messages/admin_settings_value_label.js";
  import SettingRow from "@hmziqrs/brand-svelte/blocks/app/settings/setting-row.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import { Switch } from "@hmziqrs/brand-svelte/ui/switch";

  interface Entry {
    description: string;
    key: string;
    type: string;
    value: string;
  }

  interface Props {
    entries: Entry[];
    status: "pending" | "error" | "success";
    saving: boolean;
    onRetry: () => void;
    save: (key: string, value: string) => Promise<boolean>;
  }

  let { entries, status, saving, onRetry, save }: Props = $props();

  let editingKey = $state("");
  let draft = $state("");

  const labels: Record<string, () => string> = {
    blog_comments_enabled: admin_settings_blog_comments,
    file_upload_max_mb: admin_settings_upload_size,
    maintenance_message: admin_settings_maintenance_message,
    registration_enabled: admin_settings_registration,
  };

  function startEdit(entry: Entry) {
    editingKey = entry.key;
    draft = entry.value;
  }

  async function commit(key: string) {
    if (await save(key, draft)) editingKey = "";
  }
</script>

{#if status === "pending"}
  <Skeleton shape="table" rows={4} />
{:else if status === "error"}
  <ErrorState size="section" title={admin_settings_config_failed()} retry {onRetry} />
{:else}
  <div class="divide-border flex flex-col divide-y">
    {#each entries as entry (entry.key)}
      {const label = $derived(labels[entry.key]?.() ?? entry.key)}
      <div class="py-3">
        <SettingRow {label} description={entry.description} orientation="horizontal">
          {#if entry.type === "boolean"}
            <Switch
              aria-label={label}
              checked={entry.value === "true"}
              disabled={saving}
              onCheckedChange={(checked: boolean) => void save(entry.key, String(checked))}
            />
          {:else if editingKey === entry.key}
            <div class="flex items-center gap-2">
              <Input class="w-32" aria-label={admin_settings_value_label()} bind:value={draft} />
              <Button size="sm" disabled={saving} onclick={() => commit(entry.key)}>{admin_common_save()}</Button>
              <Button size="sm" variant="outline" onclick={() => (editingKey = "")}>{admin_common_cancel()}</Button>
            </div>
          {:else}
            <Button size="sm" variant="outline" onclick={() => startEdit(entry)}>{entry.value}</Button>
          {/if}
        </SettingRow>
      </div>
    {/each}
  </div>
{/if}
