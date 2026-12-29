<script lang="ts">
  import { common_generic_error } from "#lib/paraglide/messages/common_generic_error.js";
  import { settings_deactivate_description } from "#lib/paraglide/messages/settings_deactivate_description.js";
  import { settings_deactivate_failed } from "#lib/paraglide/messages/settings_deactivate_failed.js";
  import { settings_deactivate_title } from "#lib/paraglide/messages/settings_deactivate_title.js";
  import { settings_deactivating } from "#lib/paraglide/messages/settings_deactivating.js";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { goto } from "$app/navigation";
  import { authClient } from "#lib/auth-client.ts";
  import { homeHref } from "#lib/site-chrome.ts";
  import { readApiError } from "#src/routes/(app)/errors.ts";

  let loading = $state(false);
  let error = $state("");

  async function deactivate() {
    loading = true;
    error = "";
    try {
      const res = await fetch("/api/account/deactivate", { method: "PATCH" });
      if (!res.ok) {
        error = await readApiError(res, settings_deactivate_failed());
        return;
      }
      await authClient.signOut();
      void goto(homeHref());
    } catch {
      error = common_generic_error();
    } finally {
      loading = false;
    }
  }
</script>

<SettingsSection title={settings_deactivate_title()} description={settings_deactivate_description()} tone="destructive">
  <div class="p-4">
    <div class="flex flex-col gap-3">
      {#if error}
        <Notice tone="destructive" title={error} />
      {/if}
      <div>
        <Button variant="outline" onclick={deactivate} disabled={loading}>
          {loading ? settings_deactivating() : settings_deactivate_title()}
        </Button>
      </div>
    </div>
  </div>
</SettingsSection>
