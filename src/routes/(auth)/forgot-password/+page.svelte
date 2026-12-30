<script lang="ts">
  import ForgotPasswordForm from "@hmziqrs/brand-svelte/blocks/app/auth/forgot-password-form.svelte";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { authClient, useSession } from "#lib/auth-client.ts";
  import AuthFrame from "#lib/domains/auth/auth-frame.svelte";
  import { refusalText } from "#lib/refusal-text.ts";
  import { auth_forgot_description } from "#lib/paraglide/messages/auth_forgot_description.js";
  import { auth_forgot_failed } from "#lib/paraglide/messages/auth_forgot_failed.js";
  import { auth_generic_error } from "#lib/paraglide/messages/auth_generic_error.js";
  import { auth_reset_password } from "#lib/paraglide/messages/auth_reset_password.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { forgotPasswordSchema } from "#lib/domains/auth/contract.ts";
  import { invalid, type FormResult } from "#src/routes/(auth)/form-result.ts";

  const session = useSession();

  let result = $state<FormResult>();
  let pending = $state(false);
  let sentTo = $state<string>();

  $effect(() => {
    const user = $session.data?.user ?? page.data.user;
    if (user) {
      goto(localizeHref("/app"), { replaceState: true });
    }
  });

  async function handleSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    const parsed = forgotPasswordSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) {
      result = invalid(parsed.error);
      return;
    }
    result = undefined;
    pending = true;
    try {
      const response = await authClient.requestPasswordReset({
        email: parsed.data.email,
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (response.error) {
        result = { message: refusalText(response.error, auth_forgot_failed()) };
        return;
      }
      sentTo = parsed.data.email;
    } catch {
      result = { message: auth_generic_error() };
    } finally {
      pending = false;
    }
  }
</script>

<AuthFrame title={auth_reset_password()} description={auth_forgot_description()}>
  <form method="post" novalidate onsubmit={handleSubmit}>
    <ForgotPasswordForm
      {result}
      {pending}
      links={{ signIn: localizeHref("/login") }}
      {...sentTo ? { sentTo } : {}}
    />
  </form>
</AuthFrame>
