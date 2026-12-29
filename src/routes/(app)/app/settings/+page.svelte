<script lang="ts">
  import { nav_app_settings } from "#lib/paraglide/messages/nav_app_settings.js";
  import { settings_description } from "#lib/paraglide/messages/settings_description.js";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";

  import AccountsSection from "#src/routes/(app)/_settings/accounts-section.svelte";
  import ActivitySection from "#src/routes/(app)/_settings/activity-section.svelte";
  import ConsentSection from "#src/routes/(app)/_settings/consent-section.svelte";
  import DeactivateSection from "#src/routes/(app)/_settings/deactivate-section.svelte";
  import DeleteSection from "#src/routes/(app)/_settings/delete-section.svelte";
  import ExportSection from "#src/routes/(app)/_settings/export-section.svelte";
  import PasskeysSection from "#src/routes/(app)/_settings/passkeys-section.svelte";
  import PasswordSection from "#src/routes/(app)/_settings/password-section.svelte";
  import PushSection from "#src/routes/(app)/_settings/push-section.svelte";
  import SessionsSection from "#src/routes/(app)/_settings/sessions-section.svelte";
  import TwoFactorSection from "#src/routes/(app)/_settings/two-factor-section.svelte";
</script>

<AppPage width="narrow">
  <div class="flex flex-col gap-8">
    <AppPageHeader title={nav_app_settings()} description={settings_description()} />

    <PasswordSection />
    <TwoFactorSection />
    <AccountsSection />
    <SessionsSection />
    <ActivitySection />
    <PasskeysSection />
    <PushSection />
    <ExportSection />
    <ConsentSection />
    <DeactivateSection />
    <DeleteSection />
  </div>
</AppPage>
