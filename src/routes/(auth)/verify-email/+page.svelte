<script lang="ts">
  import StatusPanel from "@hmziqrs/brand-svelte/blocks/site/status-panel.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Field from "@hmziqrs/brand-svelte/ui/field";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { z } from "zod/v4";

  import { page } from "$app/state";
  import { authClient } from "#lib/auth-client.ts";
  import AuthFrame from "#lib/domains/auth/auth-frame.svelte";
  import { refusalText } from "#lib/refusal-text.ts";
  import { auth_back_to_login } from "#lib/paraglide/messages/auth_back_to_login.js";
  import { auth_email_label } from "#lib/paraglide/messages/auth_email_label.js";
  import { auth_generic_error } from "#lib/paraglide/messages/auth_generic_error.js";
  import { auth_verify_description } from "#lib/paraglide/messages/auth_verify_description.js";
  import { auth_verify_done_body } from "#lib/paraglide/messages/auth_verify_done_body.js";
  import { auth_verify_done_title } from "#lib/paraglide/messages/auth_verify_done_title.js";
  import { auth_verify_login_action } from "#lib/paraglide/messages/auth_verify_login_action.js";
  import { auth_verify_resend } from "#lib/paraglide/messages/auth_verify_resend.js";
  import { auth_verify_resend_failed } from "#lib/paraglide/messages/auth_verify_resend_failed.js";
  import { auth_verify_resent } from "#lib/paraglide/messages/auth_verify_resent.js";
  import { auth_verify_sent_body } from "#lib/paraglide/messages/auth_verify_sent_body.js";
  import { brandkit_auth_email_placeholder } from "#lib/paraglide/messages/brandkit_auth_email_placeholder.js";
  import { brandkit_auth_link_invalid } from "#lib/paraglide/messages/brandkit_auth_link_invalid.js";
  import { brandkit_auth_sending } from "#lib/paraglide/messages/brandkit_auth_sending.js";
  import { brandkit_auth_verify_email } from "#lib/paraglide/messages/brandkit_auth_verify_email.js";
  import { brandkit_auth_verifying } from "#lib/paraglide/messages/brandkit_auth_verifying.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { email as emailSchema } from "#lib/validators/common.ts";

  const resendSchema = z.object({ email: emailSchema });

  let status = $state<"sent" | "verifying" | "verified" | "failed">("sent");
  let resent = $state(false);
  let pending = $state(false);
  let fieldError = $state("");
  let formError = $state("");

  const token = $derived(page.url.searchParams.get("token") ?? "");
  let address = $derived(page.url.searchParams.get("email") ?? "");

  let attempted = false;
  $effect(() => {
    if (token && !attempted) {
      attempted = true;
      verify(token);
    }
  });

  async function verify(value: string) {
    status = "verifying";
    try {
      const response = await authClient.verifyEmail({ query: { token: value } });
      status = response.error ? "failed" : "verified";
    } catch {
      status = "failed";
    }
  }

  async function handleResend(event: SubmitEvent) {
    event.preventDefault();
    fieldError = "";
    formError = "";
    const parsed = resendSchema.safeParse({ email: address });
    if (!parsed.success) {
      fieldError = parsed.error.issues[0]?.message ?? "";
      return;
    }
    pending = true;
    try {
      const response = await authClient.sendVerificationEmail({
        callbackURL: localizeHref("/verify-email"),
        email: parsed.data.email,
      });
      if (response.error) {
        formError = refusalText(response.error, auth_verify_resend_failed());
        return;
      }
      resent = true;
    } catch {
      formError = auth_generic_error();
    } finally {
      pending = false;
    }
  }
</script>

<AuthFrame title={brandkit_auth_verify_email()} description={auth_verify_description()}>
  {#if status === "verifying"}
    <StatusPanel as="h2" title={brandkit_auth_verifying()} />
  {:else if status === "verified"}
    <StatusPanel as="h2" tone="success" title={auth_verify_done_title()} lede={auth_verify_done_body()}>
      {#snippet actions()}
        <Button href={localizeHref("/login")}>{auth_verify_login_action()}</Button>
      {/snippet}
    </StatusPanel>
  {:else}
    {#if status === "failed"}
      <StatusPanel as="h2" tone="warning" title={brandkit_auth_link_invalid()} />
    {:else}
      <p class="text-sm text-muted-foreground">{auth_verify_sent_body()}</p>
    {/if}

    {#if resent}
      <Notice tone="success" title={auth_verify_resent()} />
    {/if}
    {#if formError}
      <Notice tone="destructive" title={formError} />
    {/if}

    <form method="post" novalidate class="flex flex-col gap-3" onsubmit={handleResend}>
      <Field.Field data-invalid={fieldError ? true : undefined}>
        <Field.Label for="email">{auth_email_label()}</Field.Label>
        <Input
          id="email"
          name="email"
          type="email"
          autocomplete="email"
          placeholder={brandkit_auth_email_placeholder()}
          bind:value={address}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? "email-error" : undefined}
        />
        {#if fieldError}
          <Field.Error id="email-error">{fieldError}</Field.Error>
        {/if}
      </Field.Field>
      <Button type="submit" variant={status === "failed" ? "default" : "outline"} disabled={pending}>
        {pending ? brandkit_auth_sending() : auth_verify_resend()}
      </Button>
    </form>

    <Button variant="link" href={localizeHref("/login")}>{auth_back_to_login()}</Button>
  {/if}
</AuthFrame>
