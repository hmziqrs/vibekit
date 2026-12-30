<script lang="ts">
  import { settings_delete_body } from "#lib/paraglide/messages/settings_delete_body.js";
  import { settings_delete_description } from "#lib/paraglide/messages/settings_delete_description.js";
  import { settings_delete_failed } from "#lib/paraglide/messages/settings_delete_failed.js";
  import { settings_delete_title } from "#lib/paraglide/messages/settings_delete_title.js";
  import { settings_reactivate_link } from "#lib/paraglide/messages/settings_reactivate_link.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { goto } from "$app/navigation";
  import { authClient } from "#lib/auth-client.ts";
  import { homeHref } from "#lib/site-chrome.ts";
  import { attempt, readApiError } from "#src/routes/(app)/errors.ts";

  let confirmOpen = $state(false);

  function deleteAccount() {
    return attempt(async () => {
      const res = await fetch("/api/account", { method: "DELETE" });
      if (!res.ok) throw new Error(await readApiError(res, settings_delete_failed()));
      await authClient.signOut();
      await goto(homeHref());
    }, settings_delete_failed());
  }
</script>

<ConfirmAction
  bind:open={confirmOpen}
  title={settings_delete_title()}
  description={settings_delete_body()}
  confirmLabel={settings_delete_title()}
  confirmText="DELETE"
  onConfirm={deleteAccount}
/>

<SettingsSection title={settings_delete_title()} description={settings_delete_description()} tone="destructive">
  <div class="p-4">
    <div class="flex flex-wrap gap-3">
      <Button variant="destructive" onclick={() => (confirmOpen = true)}>{settings_delete_title()}</Button>
      <Button variant="link" href={localizeHref("/reactivate")}>{settings_reactivate_link()}</Button>
    </div>
  </div>
</SettingsSection>
