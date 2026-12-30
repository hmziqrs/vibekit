<script lang="ts">
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { Checkbox } from "@hmziqrs/brand-svelte/ui/checkbox";
  import * as Field from "@hmziqrs/brand-svelte/ui/field";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import * as InputOTP from "@hmziqrs/brand-svelte/ui/input-otp";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { authClient, useSession } from "#lib/auth-client.ts";
  import AuthFrame from "#lib/domains/auth/auth-frame.svelte";
  import { refusalText } from "#lib/refusal-text.ts";
  import { auth_twofactor_backup_description } from "#lib/paraglide/messages/auth_twofactor_backup_description.js";
  import { auth_twofactor_backup_invalid } from "#lib/paraglide/messages/auth_twofactor_backup_invalid.js";
  import { auth_twofactor_backup_label } from "#lib/paraglide/messages/auth_twofactor_backup_label.js";
  import { auth_twofactor_backup_required } from "#lib/paraglide/messages/auth_twofactor_backup_required.js";
  import { auth_twofactor_code_invalid } from "#lib/paraglide/messages/auth_twofactor_code_invalid.js";
  import { auth_twofactor_code_label } from "#lib/paraglide/messages/auth_twofactor_code_label.js";
  import { auth_twofactor_code_required } from "#lib/paraglide/messages/auth_twofactor_code_required.js";
  import { auth_twofactor_failed } from "#lib/paraglide/messages/auth_twofactor_failed.js";
  import { auth_twofactor_submit } from "#lib/paraglide/messages/auth_twofactor_submit.js";
  import { auth_twofactor_title } from "#lib/paraglide/messages/auth_twofactor_title.js";
  import { auth_twofactor_totp_description } from "#lib/paraglide/messages/auth_twofactor_totp_description.js";
  import { auth_twofactor_trust_label } from "#lib/paraglide/messages/auth_twofactor_trust_label.js";
  import { auth_twofactor_use_backup } from "#lib/paraglide/messages/auth_twofactor_use_backup.js";
  import { auth_twofactor_use_totp } from "#lib/paraglide/messages/auth_twofactor_use_totp.js";
  import { brandkit_auth_verifying } from "#lib/paraglide/messages/brandkit_auth_verifying.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  const BACKUP_FORMAT = "XXXX-XXXX";
  const CODE_LENGTH = 6;

  const session = useSession();

  let mode = $state<"totp" | "backup">("totp");
  let code = $state("");
  let trustDevice = $state(false);
  let errorMessage = $state("");
  let loading = $state(false);

  $effect(() => {
    const user = $session.data?.user ?? page.data.user;
    if (user) {
      goto(localizeHref("/app"), { replaceState: true });
    }
  });

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const totp = mode === "totp";
    const value = code.trim();
    if (!value) {
      errorMessage = totp ? auth_twofactor_code_required() : auth_twofactor_backup_required();
      return;
    }

    loading = true;
    errorMessage = "";
    try {
      const body = { code: value, trustDevice };
      const response = totp
        ? await authClient.twoFactor.verifyTotp(body)
        : await authClient.twoFactor.verifyBackupCode(body);
      if (response.error) {
        const invalid = totp ? auth_twofactor_code_invalid() : auth_twofactor_backup_invalid();
        errorMessage = refusalText(response.error, invalid);
        code = "";
        return;
      }
      goto(localizeHref("/app"), { replaceState: true });
    } catch {
      errorMessage = auth_twofactor_failed();
    } finally {
      loading = false;
    }
  }

  function switchMode() {
    mode = mode === "totp" ? "backup" : "totp";
    code = "";
    errorMessage = "";
  }
</script>

<AuthFrame
  title={auth_twofactor_title()}
  description={mode === "totp" ? auth_twofactor_totp_description() : auth_twofactor_backup_description()}
>
  <form method="post" novalidate class="flex flex-col gap-4" onsubmit={handleSubmit}>
    {#if errorMessage}
      <Notice tone="destructive" title={errorMessage} />
    {/if}

    <Field.Field>
      <Field.Label for="code">
        {mode === "totp" ? auth_twofactor_code_label() : auth_twofactor_backup_label()}
      </Field.Label>
      {#if mode === "totp"}
        <InputOTP.Root inputId="code" name="code" maxlength={CODE_LENGTH} bind:value={code}>
          {#snippet children({ cells })}
            <InputOTP.Group>
              {#each cells as cell, index (index)}
                <InputOTP.Slot {cell} />
              {/each}
            </InputOTP.Group>
          {/snippet}
        </InputOTP.Root>
      {:else}
        <Input id="code" name="code" autocomplete="off" placeholder={BACKUP_FORMAT} bind:value={code} />
      {/if}
    </Field.Field>

    <Field.Field orientation="horizontal">
      <Checkbox id="trust-device" bind:checked={trustDevice} />
      <Field.Label for="trust-device">{auth_twofactor_trust_label()}</Field.Label>
    </Field.Field>

    <Button type="submit" disabled={loading}>
      {loading ? brandkit_auth_verifying() : auth_twofactor_submit()}
    </Button>
  </form>

  <Button variant="link" onclick={switchMode}>
    {mode === "totp" ? auth_twofactor_use_backup() : auth_twofactor_use_totp()}
  </Button>
</AuthFrame>
