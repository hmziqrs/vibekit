<script lang="ts">
  import { refusalText } from "#lib/refusal-text.ts";
  import { security_two_factor_cancel_setup } from "#lib/paraglide/messages/security_two_factor_cancel_setup.js";
  import { security_two_factor_code_label } from "#lib/paraglide/messages/security_two_factor_code_label.js";
  import { security_two_factor_code_required } from "#lib/paraglide/messages/security_two_factor_code_required.js";
  import { security_two_factor_codes_hint } from "#lib/paraglide/messages/security_two_factor_codes_hint.js";
  import { security_two_factor_invalid_code } from "#lib/paraglide/messages/security_two_factor_invalid_code.js";
  import { security_two_factor_manual } from "#lib/paraglide/messages/security_two_factor_manual.js";
  import { security_two_factor_qr_alt } from "#lib/paraglide/messages/security_two_factor_qr_alt.js";
  import { security_two_factor_qr_failed } from "#lib/paraglide/messages/security_two_factor_qr_failed.js";
  import { security_two_factor_qr_loading } from "#lib/paraglide/messages/security_two_factor_qr_loading.js";
  import { security_two_factor_scan_hint } from "#lib/paraglide/messages/security_two_factor_scan_hint.js";
  import { security_two_factor_step_codes } from "#lib/paraglide/messages/security_two_factor_step_codes.js";
  import { security_two_factor_step_scan } from "#lib/paraglide/messages/security_two_factor_step_scan.js";
  import { security_two_factor_step_verify } from "#lib/paraglide/messages/security_two_factor_step_verify.js";
  import { security_two_factor_verify } from "#lib/paraglide/messages/security_two_factor_verify.js";
  import { security_two_factor_verify_failed } from "#lib/paraglide/messages/security_two_factor_verify_failed.js";
  import { security_two_factor_verify_hint } from "#lib/paraglide/messages/security_two_factor_verify_hint.js";
  import { security_two_factor_verifying } from "#lib/paraglide/messages/security_two_factor_verifying.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";

  import { authClient } from "#lib/auth-client.ts";
  import BackupCodes from "#src/routes/(app)/_settings/backup-codes.svelte";

  interface Props {
    totpUri: string;
    backupCodes: string[];
    onerror: (message: string) => void;
    onverified: () => void;
    oncancel: () => void;
  }

  let { totpUri, backupCodes, onerror, onverified, oncancel }: Props = $props();

  let qrDataUrl = $state("");
  let qrFailed = $state(false);
  let verifyCode = $state("");
  let loading = $state(false);

  $effect(() => {
    const uri = totpUri;
    qrDataUrl = "";
    qrFailed = false;
    if (!uri) return;
    void import("qrcode")
      .then(({ default: QRCode }) => QRCode.toDataURL(uri, { margin: 2, width: 200 }))
      .then((url) => {
        if (uri === totpUri) qrDataUrl = url;
      })
      .catch(() => {
        if (uri === totpUri) qrFailed = true;
      });
  });

  async function verifyAndEnable() {
    if (!verifyCode.trim()) {
      onerror(security_two_factor_code_required());
      return;
    }
    loading = true;
    onerror("");
    try {
      const res = await authClient.twoFactor.verifyTotp({ code: verifyCode.trim() });
      if (res?.error) {
        onerror(refusalText(res.error, security_two_factor_invalid_code()));
        return;
      }
      verifyCode = "";
      onverified();
    } catch {
      onerror(security_two_factor_verify_failed());
    } finally {
      loading = false;
    }
  }

  function submitVerification(event: SubmitEvent) {
    event.preventDefault();
    void verifyAndEnable();
  }

  function cancel() {
    onerror("");
    oncancel();
  }
</script>

<h3 class="text-sm font-medium">{security_two_factor_step_scan()}</h3>
<p class="text-sm text-muted-foreground">{security_two_factor_scan_hint()}</p>
{#if qrDataUrl}
  <img src={qrDataUrl} alt={security_two_factor_qr_alt()} width="200" height="200" class="rounded-card" />
{:else}
  <p class="text-sm text-muted-foreground" role="status">
    {qrFailed ? security_two_factor_qr_failed() : security_two_factor_qr_loading()}
  </p>
{/if}
<details>
  <summary class="text-sm">{security_two_factor_manual()}</summary>
  <p class="mt-2 font-mono text-xs break-all" dir="ltr">{totpUri}</p>
</details>
<h3 class="text-sm font-medium">{security_two_factor_step_codes()}</h3>
<p class="text-sm text-muted-foreground">{security_two_factor_codes_hint()}</p>
<BackupCodes codes={backupCodes} />
<h3 class="text-sm font-medium">{security_two_factor_step_verify()}</h3>
<p class="text-sm text-muted-foreground">{security_two_factor_verify_hint()}</p>
<form onsubmit={submitVerification} novalidate class="flex gap-3">
  <Input
    bind:value={verifyCode}
    placeholder="000000"
    autocomplete="one-time-code"
    aria-label={security_two_factor_code_label()}
    dir="ltr"
  />
  <Button type="submit" disabled={loading}>
    {loading ? security_two_factor_verifying() : security_two_factor_verify()}
  </Button>
</form>
<div>
  <Button variant="ghost" onclick={cancel}>
    {security_two_factor_cancel_setup()}
  </Button>
</div>
