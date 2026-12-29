<script lang="ts">
  import { settings_consent_accept } from "#lib/paraglide/messages/settings_consent_accept.js";
  import { settings_consent_accepted } from "#lib/paraglide/messages/settings_consent_accepted.js";
  import { settings_consent_declined } from "#lib/paraglide/messages/settings_consent_declined.js";
  import { settings_consent_description } from "#lib/paraglide/messages/settings_consent_description.js";
  import { settings_consent_none } from "#lib/paraglide/messages/settings_consent_none.js";
  import { settings_consent_title } from "#lib/paraglide/messages/settings_consent_title.js";
  import { settings_consent_withdraw } from "#lib/paraglide/messages/settings_consent_withdraw.js";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { acceptConsent, getConsentStatus, initConsent, withdrawConsent } from "#lib/consent.svelte.ts";

  const status = $derived(getConsentStatus());
  initConsent();
</script>

<SettingsSection title={settings_consent_title()} description={settings_consent_description()}>
  <div class="p-4">
    <div class="flex flex-wrap items-center gap-3">
      {#if status === "accepted"}
        <Tag tone="success">{settings_consent_accepted()}</Tag>
        <Button variant="outline" size="sm" onclick={withdrawConsent}>{settings_consent_withdraw()}</Button>
      {:else if status === "declined"}
        <Tag tone="warning">{settings_consent_declined()}</Tag>
        <Button size="sm" onclick={acceptConsent}>{settings_consent_accept()}</Button>
      {:else}
        <p class="text-sm text-muted-foreground">{settings_consent_none()}</p>
      {/if}
    </div>
  </div>
</SettingsSection>
