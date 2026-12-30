<script lang="ts">
  import PasswordInput from "@hmziqrs/brand-svelte/blocks/app/auth/password-input.svelte";
  import SignUpForm from "@hmziqrs/brand-svelte/blocks/app/auth/sign-up-form.svelte";
  import FieldRow from "@hmziqrs/brand-svelte/blocks/app/settings/field-row.svelte";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import PasswordStrength from "#lib/app/password-strength.svelte";
  import { signUp, useSession } from "#lib/auth-client.ts";
  import AuthFrame from "#lib/domains/auth/auth-frame.svelte";
  import SocialProviders from "#lib/domains/auth/social-providers.svelte";
  import { refusalText } from "#lib/refusal-text.ts";
  import { auth_register } from "#lib/paraglide/messages/auth_register.js";
  import { auth_register_confirm_label } from "#lib/paraglide/messages/auth_register_confirm_label.js";
  import { auth_register_description } from "#lib/paraglide/messages/auth_register_description.js";
  import { auth_register_failed } from "#lib/paraglide/messages/auth_register_failed.js";
  import { password_tip_length } from "#lib/paraglide/messages/password_tip_length.js";
  import { password_tip_lowercase } from "#lib/paraglide/messages/password_tip_lowercase.js";
  import { password_tip_number } from "#lib/paraglide/messages/password_tip_number.js";
  import { password_tip_uppercase } from "#lib/paraglide/messages/password_tip_uppercase.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { registerSchema } from "#lib/domains/auth/contract.ts";
  import { invalid, type FormResult } from "#src/routes/(auth)/form-result.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const session = useSession();
  const confirmId = "confirmPassword";

  let result = $state<FormResult>();
  let pending = $state(false);
  let typedPassword = $state("");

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
    const parsed = registerSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) {
      result = invalid(parsed.error);
      return;
    }
    result = undefined;
    pending = true;
    try {
      const { confirmPassword: _, ...account } = parsed.data;
      const response = await signUp.email(account);
      if (response.error) {
        result = { message: refusalText(response.error, auth_register_failed()) };
        return;
      }
      goto(localizeHref(`/verify-email?email=${encodeURIComponent(parsed.data.email)}`), { replaceState: true });
    } catch {
      result = { message: auth_register_failed() };
    } finally {
      pending = false;
    }
  }
</script>

<AuthFrame title={auth_register()} description={auth_register_description()}>
  <form method="post" novalidate onsubmit={handleSubmit} oninput={trackPassword}>
    <SignUpForm
      {result}
      {pending}
      links={{ signIn: localizeHref("/login"), terms: localizeHref("/terms"), privacy: localizeHref("/privacy") }}
      passwordRules={[
        { label: password_tip_length(), pattern: ".{8,}" },
        { label: password_tip_uppercase(), pattern: "[A-Z]" },
        { label: password_tip_lowercase(), pattern: "[a-z]" },
        { label: password_tip_number(), pattern: "[0-9]" },
      ]}
    >
      {#snippet fields(defaultFields)}
        <SocialProviders providers={data.providers} callbackURL={localizeHref("/app")} onerror={(message) => (result = { message })} />
        {@render defaultFields()}
        <PasswordStrength password={typedPassword} tips={false} />
        <FieldRow label={auth_register_confirm_label()} for={confirmId} {...confirmError ? { error: confirmError } : {}}>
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
    </SignUpForm>
  </form>
</AuthFrame>
