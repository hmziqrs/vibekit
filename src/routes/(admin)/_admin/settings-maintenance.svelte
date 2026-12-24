<script lang="ts">
  import { admin_common_cancel } from "#lib/paraglide/messages/admin_common_cancel.js";
  import { admin_common_save } from "#lib/paraglide/messages/admin_common_save.js";
  import { admin_settings_edit_message } from "#lib/paraglide/messages/admin_settings_edit_message.js";
  import { admin_settings_maintenance_default } from "#lib/paraglide/messages/admin_settings_maintenance_default.js";
  import { admin_settings_maintenance_message } from "#lib/paraglide/messages/admin_settings_maintenance_message.js";
  import { admin_settings_maintenance_off } from "#lib/paraglide/messages/admin_settings_maintenance_off.js";
  import { admin_settings_maintenance_on } from "#lib/paraglide/messages/admin_settings_maintenance_on.js";
  import { admin_settings_maintenance_title } from "#lib/paraglide/messages/admin_settings_maintenance_title.js";
  import { admin_settings_maintenance_toggle } from "#lib/paraglide/messages/admin_settings_maintenance_toggle.js";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Card from "@hmziqrs/brand-svelte/ui/card";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import { Switch } from "@hmziqrs/brand-svelte/ui/switch";

  import TextField from "#src/routes/(admin)/_admin/text-field.svelte";

  interface Props {
    entries: { key: string; value: string }[];
    pending: boolean;
    saving: boolean;
    save: (key: string, value: string) => Promise<boolean>;
  }

  let { entries, pending, saving, save }: Props = $props();

  let editing = $state(false);
  let draft = $state("");

  const mode = $derived(entries.find((entry) => entry.key === "maintenance_mode"));
  const message = $derived(entries.find((entry) => entry.key === "maintenance_message")?.value);
  const active = $derived(mode?.value === "true");

  async function commit() {
    if (await save("maintenance_message", draft)) editing = false;
  }
</script>

{#if pending}
  <Skeleton class="h-32 w-full" />
{:else}
  <Card.Root>
    <Card.Header>
      <Card.Title>{admin_settings_maintenance_title()}</Card.Title>
      <Card.Description>{active ? admin_settings_maintenance_on() : admin_settings_maintenance_off()}</Card.Description>
      <Card.Action>
        <Switch
          aria-label={admin_settings_maintenance_toggle()}
          checked={active}
          disabled={saving || !mode}
          onCheckedChange={(checked: boolean) => void save("maintenance_mode", String(checked))}
        />
      </Card.Action>
    </Card.Header>
  </Card.Root>
  {#if active}
    <Notice tone="warning" title={admin_settings_maintenance_message()}>
      {#if editing}
        <TextField label={admin_settings_maintenance_message()} multiline bind:value={draft} />
      {:else}
        <p>{message ?? admin_settings_maintenance_default()}</p>
      {/if}
      {#snippet actions()}
        {#if editing}
          <Button size="sm" disabled={saving} onclick={commit}>{admin_common_save()}</Button>
          <Button size="sm" variant="outline" onclick={() => (editing = false)}>{admin_common_cancel()}</Button>
        {:else}
          <Button
            size="sm"
            variant="outline"
            onclick={() => {
              draft = message ?? "";
              editing = true;
            }}
          >
            {admin_settings_edit_message()}
          </Button>
        {/if}
      {/snippet}
    </Notice>
  {/if}
{/if}
