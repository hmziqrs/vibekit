<script lang="ts">
  import { security_two_factor_description } from "#lib/paraglide/messages/security_two_factor_description.js";
  import { security_two_factor_load_failed } from "#lib/paraglide/messages/security_two_factor_load_failed.js";
  import { security_two_factor_required } from "#lib/paraglide/messages/security_two_factor_required.js";
  import { security_two_factor_title } from "#lib/paraglide/messages/security_two_factor_title.js";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";

  import { page } from "$app/state";
  import { authClient } from "#lib/auth-client.ts";
  import TwoFactorEnable from "#src/routes/(app)/_settings/two-factor-enable.svelte";
  import TwoFactorManage from "#src/routes/(app)/_settings/two-factor-manage.svelte";
  import TwoFactorSetup from "#src/routes/(app)/_settings/two-factor-setup.svelte";

  const require2fa = $derived(page.url.searchParams.get("require2fa") === "1");
  let status = $state<"enabled" | "enabling" | "idle" | "unknown">("unknown");
  let error = $state("");
  let totpUri = $state("");
  let backupCodes = $state<string[]>([]);
  let showNewCodes = $state(false);

  $effect(() => {
    void loadStatus();
  });

  async function loadStatus() {
    const { data } = await authClient.getSession().catch(() => ({ data: null }));
    if (data) status = data.user.twoFactorEnabled ? "enabled" : "idle";
    else error = security_two_factor_load_failed();
  }

  function report(message: string) {
    error = message;
  }

  function startSetup(uri: string, codes: string[]) {
    totpUri = uri;
    backupCodes = codes;
    status = "enabling";
  }

  function showRegenerated(codes: string[]) {
    backupCodes = codes;
    showNewCodes = true;
  }
</script>

<SettingsSection title={security_two_factor_title()} description={security_two_factor_description()}>
  <div class="p-4">
    <div class="flex flex-col gap-4">
      {#if require2fa}
        <Notice tone="warning" title={security_two_factor_required()} />
      {/if}
      {#if error}
        <Notice tone="destructive" title={error} />
      {/if}
      {#if status === "idle"}
        <TwoFactorEnable onerror={report} onenabled={startSetup} />
      {:else if status === "enabling"}
        <TwoFactorSetup
          {totpUri}
          {backupCodes}
          onerror={report}
          onverified={() => (status = "enabled")}
          oncancel={() => (status = "idle")}
        />
      {:else if status === "enabled"}
        <TwoFactorManage
          newCodes={showNewCodes ? backupCodes : []}
          onerror={report}
          onregenerated={showRegenerated}
          ondisabled={() => (status = "idle")}
        />
      {/if}
    </div>
  </div>
</SettingsSection>
