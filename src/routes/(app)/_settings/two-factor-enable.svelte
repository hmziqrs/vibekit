<script lang="ts">
  import { refusalText } from "#lib/refusal-text.ts";
  import { common_cancel } from "#lib/paraglide/messages/common_cancel.js";
  import { common_continue } from "#lib/paraglide/messages/common_continue.js";
  import { search_loading } from "#lib/paraglide/messages/search_loading.js";
  import { security_two_factor_begin } from "#lib/paraglide/messages/security_two_factor_begin.js";
  import { security_two_factor_enable } from "#lib/paraglide/messages/security_two_factor_enable.js";
  import { security_two_factor_enable_failed } from "#lib/paraglide/messages/security_two_factor_enable_failed.js";
  import { security_two_factor_enable_password } from "#lib/paraglide/messages/security_two_factor_enable_password.js";
  import { security_two_factor_unsupported } from "#lib/paraglide/messages/security_two_factor_unsupported.js";
  import { settings_your_password } from "#lib/paraglide/messages/settings_your_password.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";

  import { authClient } from "#lib/auth-client.ts";

  interface Props {
    onerror: (message: string) => void;
    onenabled: (totpUri: string, backupCodes: string[]) => void;
  }

  let { onerror, onenabled }: Props = $props();

  let confirming = $state(false);
  let password = $state("");
  let loading = $state(false);

  async function enable() {
    if (!password.trim()) {
      onerror(security_two_factor_enable_password());
      return;
    }
    loading = true;
    onerror("");
    try {
      const res = await authClient.twoFactor.enable({ password });
      if (res?.error) {
        onerror(refusalText(res.error, security_two_factor_enable_failed()));
        return;
      }
      if (res.data) {
        if (!("totpURI" in res.data)) {
          onerror(security_two_factor_unsupported());
          return;
        }
        confirming = false;
        password = "";
        onenabled(res.data.totpURI ?? "", res.data.backupCodes ?? []);
      }
    } catch {
      onerror(security_two_factor_enable_failed());
    } finally {
      loading = false;
    }
  }

  function cancel() {
    confirming = false;
    password = "";
    onerror("");
  }
</script>

{#if !confirming}
  <div><Button onclick={() => (confirming = true)}>{security_two_factor_enable()}</Button></div>
{:else}
  <p class="text-sm">{security_two_factor_begin()}</p>
  <Input
    type="password"
    bind:value={password}
    placeholder={settings_your_password()}
    aria-label={settings_your_password()}
  />
  <div class="flex gap-3">
    <Button onclick={enable} disabled={loading}>
      {loading ? search_loading() : common_continue()}
    </Button>
    <Button variant="outline" onclick={cancel}>
      {common_cancel()}
    </Button>
  </div>
{/if}
