<script lang="ts">
  import { common_remove } from "#lib/paraglide/messages/common_remove.js";
  import { integrations_connect } from "#lib/paraglide/messages/integrations_connect.js";
  import { integrations_connected } from "#lib/paraglide/messages/integrations_connected.js";
  import { settings_account_not_found } from "#lib/paraglide/messages/settings_account_not_found.js";
  import { settings_accounts_description } from "#lib/paraglide/messages/settings_accounts_description.js";
  import { settings_accounts_load_failed } from "#lib/paraglide/messages/settings_accounts_load_failed.js";
  import { settings_accounts_title } from "#lib/paraglide/messages/settings_accounts_title.js";
  import { settings_link_failed } from "#lib/paraglide/messages/settings_link_failed.js";
  import { settings_not_connected } from "#lib/paraglide/messages/settings_not_connected.js";
  import { settings_provider_password } from "#lib/paraglide/messages/settings_provider_password.js";
  import { settings_unlink } from "#lib/paraglide/messages/settings_unlink.js";
  import { settings_unlink_blocked } from "#lib/paraglide/messages/settings_unlink_blocked.js";
  import { settings_unlink_failed } from "#lib/paraglide/messages/settings_unlink_failed.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { authClient } from "#lib/auth-client.ts";

  const providerNames: Record<string, string> = {
    "email-password": settings_provider_password(),
    github: "GitHub",
    google: "Google",
  };

  let linkedAccounts = $state<{ id: string; providerId: string }[]>([]);
  let loading = $state(false);
  let error = $state("");

  async function loadAccounts() {
    try {
      const res = await authClient.listAccounts();
      if (res.error) throw new Error(res.error.message);
      if (res.data) {
        linkedAccounts = res.data.map((a: { id: string; providerId: string }) => ({
          id: a.id,
          providerId: a.providerId,
        }));
      }
    } catch {
      error = settings_accounts_load_failed();
    }
  }

  async function linkProvider(provider: "github" | "google") {
    loading = true;
    error = "";
    try {
      await authClient.linkSocial({
        callbackURL: localizeHref("/app/settings"),
        provider,
      });
    } catch (caught) {
      error = caught instanceof Error ? caught.message : settings_link_failed({ provider });
      loading = false;
    }
  }

  async function unlinkProvider(providerId: string) {
    loading = true;
    error = "";
    try {
      const account = linkedAccounts.find((a) => a.providerId === providerId);
      if (!account) {
        error = settings_account_not_found();
        return;
      }
      const res = await authClient.unlinkAccount({ accountId: account.id });
      if (res.error) {
        error = res.error.message ?? settings_unlink_failed();
      }
      await loadAccounts();
    } catch (caught) {
      error = caught instanceof Error ? caught.message : settings_unlink_failed();
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    void loadAccounts();
  });
</script>

<SettingsSection title={settings_accounts_title()} description={settings_accounts_description()}>
  <div class="p-4">
    <div class="flex flex-col gap-3">
      {#if error}
        <Notice tone="destructive" title={error} />
      {/if}
      {#each ["google", "github"] as provider (provider)}
        {const isLinked = $derived(linkedAccounts.some((a) => a.providerId === provider))}
        {const canUnlink = $derived(linkedAccounts.length > 1)}
        <div class="flex items-center justify-between gap-3">
          <div>
            <p class="text-sm font-medium">{providerNames[provider] ?? provider}</p>
            <p class="text-xs text-muted-foreground">
              {isLinked ? integrations_connected() : settings_not_connected()}
            </p>
          </div>
          {#if isLinked}
            <Button
              size="sm"
              variant="outline"
              onclick={() => unlinkProvider(provider)}
              disabled={loading || !canUnlink}
              title={canUnlink ? settings_unlink() : settings_unlink_blocked()}
            >
              {common_remove()}
            </Button>
          {:else}
            <Button size="sm" onclick={() => linkProvider(provider as "github" | "google")} disabled={loading}>
              {integrations_connect()}
            </Button>
          {/if}
        </div>
      {/each}
    </div>
  </div>
</SettingsSection>
