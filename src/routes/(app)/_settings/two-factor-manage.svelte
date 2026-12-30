<script lang="ts">
  import { common_cancel } from "#lib/paraglide/messages/common_cancel.js";
  import { common_confirm } from "#lib/paraglide/messages/common_confirm.js";
  import { security_disabling } from "#lib/paraglide/messages/security_disabling.js";
  import { security_two_factor_confirm_disable } from "#lib/paraglide/messages/security_two_factor_confirm_disable.js";
  import { security_two_factor_disable } from "#lib/paraglide/messages/security_two_factor_disable.js";
  import { security_two_factor_disable_failed } from "#lib/paraglide/messages/security_two_factor_disable_failed.js";
  import { security_two_factor_disable_hint } from "#lib/paraglide/messages/security_two_factor_disable_hint.js";
  import { security_two_factor_disable_password } from "#lib/paraglide/messages/security_two_factor_disable_password.js";
  import { security_two_factor_new_codes } from "#lib/paraglide/messages/security_two_factor_new_codes.js";
  import { security_two_factor_on } from "#lib/paraglide/messages/security_two_factor_on.js";
  import { security_two_factor_regenerate } from "#lib/paraglide/messages/security_two_factor_regenerate.js";
  import { security_two_factor_regenerate_failed } from "#lib/paraglide/messages/security_two_factor_regenerate_failed.js";
  import { security_two_factor_regenerate_hint } from "#lib/paraglide/messages/security_two_factor_regenerate_hint.js";
  import { security_two_factor_regenerate_password } from "#lib/paraglide/messages/security_two_factor_regenerate_password.js";
  import { security_two_factor_regenerating } from "#lib/paraglide/messages/security_two_factor_regenerating.js";
  import { settings_your_password } from "#lib/paraglide/messages/settings_your_password.js";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";

  import { authClient } from "#lib/auth-client.ts";
  import BackupCodes from "#src/routes/(app)/_settings/backup-codes.svelte";

  interface Props {
    newCodes: string[];
    onerror: (message: string) => void;
    onregenerated: (codes: string[]) => void;
    ondisabled: () => void;
  }

  let { newCodes, onerror, onregenerated, ondisabled }: Props = $props();

  let loading = $state(false);
  let showDisableConfirm = $state(false);
  let disablePassword = $state("");
  let showRegenerateConfirm = $state(false);
  let regeneratePassword = $state("");

  async function disable() {
    if (!disablePassword.trim()) {
      onerror(security_two_factor_disable_password());
      return;
    }
    loading = true;
    onerror("");
    try {
      const res = await authClient.twoFactor.disable({ password: disablePassword });
      if (res?.error) {
        onerror(res.error.message ?? security_two_factor_disable_failed());
        return;
      }
      showDisableConfirm = false;
      disablePassword = "";
      ondisabled();
    } catch (error) {
      onerror(error instanceof Error ? error.message : security_two_factor_disable_failed());
    } finally {
      loading = false;
    }
  }

  async function regenerate() {
    if (!regeneratePassword) {
      onerror(security_two_factor_regenerate_password());
      return;
    }
    loading = true;
    onerror("");
    try {
      const res = await authClient.twoFactor.generateBackupCodes({ password: regeneratePassword });
      if (res?.error) {
        onerror(res.error.message ?? security_two_factor_regenerate_failed());
        return;
      }
      if (res.data) {
        onregenerated(res.data.backupCodes ?? []);
        showRegenerateConfirm = false;
        regeneratePassword = "";
      }
    } catch (error) {
      onerror(error instanceof Error ? error.message : security_two_factor_regenerate_failed());
    } finally {
      loading = false;
    }
  }
</script>

<Notice tone="success" title={security_two_factor_on()} />
{#if newCodes.length > 0}
  <p class="text-sm font-medium">{security_two_factor_new_codes()}</p>
  <BackupCodes codes={newCodes} />
{/if}
<div class="flex flex-wrap gap-3">
  <Button
    variant="outline"
    disabled={loading}
    onclick={() => {
      showRegenerateConfirm = true;
      onerror("");
    }}
  >
    {security_two_factor_regenerate()}
  </Button>
  <Button
    variant="destructive"
    onclick={() => {
      showDisableConfirm = true;
      onerror("");
    }}
  >
    {security_two_factor_disable()}
  </Button>
</div>
{#if showRegenerateConfirm}
  <p class="text-sm">{security_two_factor_regenerate_hint()}</p>
  <Input
    type="password"
    bind:value={regeneratePassword}
    placeholder={settings_your_password()}
    aria-label={settings_your_password()}
  />
  <div class="flex gap-3">
    <Button onclick={regenerate} disabled={loading}>
      {loading ? security_two_factor_regenerating() : common_confirm()}
    </Button>
    <Button
      variant="outline"
      onclick={() => {
        showRegenerateConfirm = false;
        regeneratePassword = "";
        onerror("");
      }}
    >
      {common_cancel()}
    </Button>
  </div>
{/if}
{#if showDisableConfirm}
  <p class="text-sm">{security_two_factor_disable_hint()}</p>
  <Input
    type="password"
    bind:value={disablePassword}
    placeholder={settings_your_password()}
    aria-label={settings_your_password()}
  />
  <div class="flex gap-3">
    <Button variant="destructive" onclick={disable} disabled={loading}>
      {loading ? security_disabling() : security_two_factor_confirm_disable()}
    </Button>
    <Button
      variant="outline"
      onclick={() => {
        showDisableConfirm = false;
        disablePassword = "";
        onerror("");
      }}
    >
      {common_cancel()}
    </Button>
  </div>
{/if}
