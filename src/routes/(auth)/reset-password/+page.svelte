<script lang="ts">
  import ResetPasswordForm from "@hmziqrs/brand-svelte/blocks/app/auth/reset-password-form.svelte";
  import PasswordInput from "@hmziqrs/brand-svelte/blocks/app/auth/password-input.svelte";
  import FieldRow from "@hmziqrs/brand-svelte/blocks/app/settings/field-row.svelte";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import PasswordStrength from "#lib/app/password-strength.svelte";
  import { authClient, useSession } from "#lib/auth-client.ts";
  import AuthFrame from "#lib/domains/auth/auth-frame.svelte";
  import { refusalText } from "#lib/refusal-text.ts";
  import { auth_generic_error } from "#lib/paraglide/messages/auth_generic_error.js";
  import { auth_reset_confirm_label } from "#lib/paraglide/messages/auth_reset_confirm_label.js";
  import { auth_reset_description } from "#lib/paraglide/messages/auth_reset_description.js";
  import { auth_reset_failed } from "#lib/paraglide/messages/auth_reset_failed.js";
  import { auth_reset_missing_token } from "#lib/paraglide/messages/auth_reset_missing_token.js";
  import { auth_reset_title } from "#lib/paraglide/messages/auth_reset_title.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { resetPasswordSchema } from "#lib/domains/auth/contract.ts";
  import { invalid, type FormResult } from "#src/routes/(auth)/form-result.ts";

  const session = useSession();
  const confirmId = "confirmPassword";

  let result = $state<FormResult>();
  let pending = $state(false);
  let done = $state(false);
  let typedPassword = $state("");

  const token = $derived(page.url.searchParams.get("token") ?? "");
  const status = $derived(!token ? "invalid" : done ? "done" : "ready");
  const confirmError = $derived(result?.field === confirmId ? result.message : undefined);

  $effect(() => {
    const user = $session.data?.user ?? page.data.user;
    if (user) {
      goto(localizeHref("/app"), { replaceState: true });
    }
  });

  function trackPassword(event: Event) {
    const { target } = event;
    if (target instanceof HTMLInputElement && target.name === "password") typedPassword = target.value;
  }

  async function handleSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const parsed = resetPasswordSchema.safeParse({ ...fields, token });
    if (!parsed.success) {
      result = invalid(parsed.error);
      return;
    }
    result = undefined;
    pending = true;
    try {
      const response = await authClient.resetPassword({ newPassword: parsed.data.password, token });
      if (response.error) {
        result = { message: refusalText(response.error, auth_reset_failed()) };
        return;
      }
      done = true;
    } catch {
      result = { message: auth_generic_error() };
    } finally {
      pending = false;
    }
  }
</script>

<AuthFrame title={auth_reset_title()} description={auth_reset_description()}>
  <form method="post" novalidate onsubmit={handleSubmit} oninput={trackPassword}>
    <ResetPasswordForm
      {result}
      {pending}
      {status}
      links={{ forgotPassword: localizeHref("/forgot-password"), signIn: localizeHref("/login") }}
      labels={{ invalidTitle: auth_reset_missing_token() }}
    >
      {#snippet fields(defaultFields)}
        {@render defaultFields()}
        <PasswordStrength password={typedPassword} />
        <FieldRow
          label={auth_reset_confirm_label()}
          for={confirmId}
          {...confirmError ? { error: confirmError } : {}}
        >
          <PasswordInput
            id={confirmId}
            name={confirmId}
            autocomplete="new-password"
            disabled={pending}
            aria-invalid={confirmError ? true : undefined}
            aria-describedby={confirmError ? `${confirmId}-error` : undefined}
          />
        </FieldRow>
      {/snippet}
    </ResetPasswordForm>
  </form>
</AuthFrame>
