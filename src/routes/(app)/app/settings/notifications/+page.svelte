<script lang="ts">
  import { common_email } from "#lib/paraglide/messages/common_email.js";
  import { common_general } from "#lib/paraglide/messages/common_general.js";
  import { common_type } from "#lib/paraglide/messages/common_type.js";
  import { nav_admin_comments } from "#lib/paraglide/messages/nav_admin_comments.js";
  import { nav_app_organizations } from "#lib/paraglide/messages/nav_app_organizations.js";
  import { nav_settings_billing } from "#lib/paraglide/messages/nav_settings_billing.js";
  import { nav_settings_security } from "#lib/paraglide/messages/nav_settings_security.js";
  import { notifications_channel_in_app } from "#lib/paraglide/messages/notifications_channel_in_app.js";
  import { notifications_channel_push } from "#lib/paraglide/messages/notifications_channel_push.js";
  import { notifications_pref_broadcast } from "#lib/paraglide/messages/notifications_pref_broadcast.js";
  import { notifications_pref_description } from "#lib/paraglide/messages/notifications_pref_description.js";
  import { notifications_pref_load_failed } from "#lib/paraglide/messages/notifications_pref_load_failed.js";
  import { notifications_pref_note } from "#lib/paraglide/messages/notifications_pref_note.js";
  import { notifications_pref_save_failed } from "#lib/paraglide/messages/notifications_pref_save_failed.js";
  import { notifications_pref_title } from "#lib/paraglide/messages/notifications_pref_title.js";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import * as Table from "@hmziqrs/brand-svelte/ui/table";
  import { Switch } from "@hmziqrs/brand-svelte/ui/switch";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import AppTableFrame from "@hmziqrs/brand-svelte/blocks/app/table/app-table-frame.svelte";
  import { errorText, request } from "#src/routes/(app)/errors.ts";

  interface NotificationPref {
    channel: string;
    enabled: boolean;
    type: string;
  }

  const types = $derived([
    { label: notifications_pref_broadcast(), type: "broadcast" },
    { label: nav_settings_billing(), type: "billing" },
    { label: nav_settings_security(), type: "security" },
    { label: nav_admin_comments(), type: "comment" },
    { label: nav_app_organizations(), type: "organization" },
    { label: common_general(), type: "general" },
  ]);

  const channels = $derived([
    { channel: "in_app", label: notifications_channel_in_app() },
    { channel: "email", label: common_email() },
    { channel: "push", label: notifications_channel_push() },
  ]);

  let preferences = $state<NotificationPref[]>([]);
  let loading = $state(true);
  let loadError = $state("");
  let saveError = $state("");
  let saving = $state<string | null>(null);

  async function loadPreferences() {
    loading = true;
    loadError = "";
    try {
      const data = await request<{ preferences?: NotificationPref[] }>(
        "/api/notifications/preferences",
        notifications_pref_load_failed(),
      );
      preferences = data.preferences ?? [];
    } catch (error) {
      loadError = errorText(error, notifications_pref_load_failed());
    } finally {
      loading = false;
    }
  }

  function isEnabled(type: string, channel: string): boolean {
    return preferences.some((p) => p.type === type && p.channel === channel && p.enabled);
  }

  async function togglePref(type: string, channel: string) {
    const enabled = !isEnabled(type, channel);
    saving = `${type}-${channel}`;
    saveError = "";
    try {
      await request("/api/notifications/preferences", notifications_pref_save_failed(), "PATCH", {
        channel,
        enabled,
        type,
      });
      const existing = preferences.find((p) => p.type === type && p.channel === channel);
      if (existing) existing.enabled = enabled;
      else preferences = [...preferences, { channel, enabled, type }];
    } catch (error) {
      saveError = errorText(error, notifications_pref_save_failed());
    } finally {
      saving = null;
    }
  }

  $effect(() => {
    void loadPreferences();
  });
</script>

<AppPage width="narrow">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={notifications_pref_title()} description={notifications_pref_description()} />

    {#if saveError}
      <Notice tone="destructive" title={saveError} />
    {/if}

    {#if loading}
      <Skeleton shape="table-rows" rows={4} />
    {:else if loadError}
      <ErrorState size="compact" title={loadError} retry onRetry={loadPreferences} />
    {:else}
      <AppTableFrame>
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>{common_type()}</Table.Head>
              {#each channels as ch (ch.channel)}
                <Table.Head>{ch.label}</Table.Head>
              {/each}
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each types as nt (nt.type)}
              <Table.Row>
                <Table.Cell>{nt.label}</Table.Cell>
                {#each channels as ch (ch.channel)}
                  <Table.Cell>
                    <Switch
                      checked={isEnabled(nt.type, ch.channel)}
                      onCheckedChange={() => togglePref(nt.type, ch.channel)}
                      disabled={saving === `${nt.type}-${ch.channel}`}
                      aria-label={`${nt.label} ${ch.label}`}
                    />
                  </Table.Cell>
                {/each}
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </AppTableFrame>
      <p class="text-sm text-muted-foreground">{notifications_pref_note()}</p>
    {/if}
  </div>
</AppPage>
