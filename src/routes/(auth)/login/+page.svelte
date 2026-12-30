<script lang="ts">
  import AuthDivider from "@hmziqrs/brand-svelte/blocks/app/auth/auth-divider.svelte";
  import SignInForm from "@hmziqrs/brand-svelte/blocks/app/auth/sign-in-form.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import KeyRound from "@lucide/svelte/icons/key-round";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { authClient, signIn, useSession } from "#lib/auth-client.ts";
  import AuthFrame from "#lib/domains/auth/auth-frame.svelte";
  import SocialProviders from "#lib/domains/auth/social-providers.svelte";
  import { auth_login } from "#lib/paraglide/messages/auth_login.js";
  import { auth_login_description } from "#lib/paraglide/messages/auth_login_description.js";
  import { auth_login_failed } from "#lib/paraglide/messages/auth_login_failed.js";
  import { auth_passkey_button } from "#lib/paraglide/messages/auth_passkey_button.js";
  import { auth_passkey_failed } from "#lib/paraglide/messages/auth_passkey_failed.js";
  import { brandkit_auth_or } from "#lib/paraglide/messages/brandkit_auth_or.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { safeNext } from "#lib/safe-next.ts";
  import { loginSchema } from "#lib/validators/auth.ts";
  import { invalid, type FormResult } from "#src/routes/(auth)/form-result.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const session = useSession();
  const callbackURL = $derived(localizeHref(safeNext(page.url.searchParams.get("next"))));

  let result = $state<FormResult>();
  let pending = $state(false);

  $effect(() => {
    const user = $session.data?.user ?? page.data.user;
    if (user) {
      goto(callbackURL, { replaceState: true });
    }
  });

  async function handlePasskeySignIn() {
    result = undefined;
    try {
      const response = await authClient.signIn.passkey();
      if (response.error) {
        result = { message: response.error.message ?? auth_passkey_failed() };
        return;
      }
      goto(callbackURL, { replaceState: true });
    } catch (error) {
      result = { message: error instanceof Error ? error.message : auth_passkey_failed() };
    }
  }

  async function handleSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    const parsed = loginSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) {
      result = invalid(parsed.error);
      return;
    }
    result = undefined;
    pending = true;
    try {
      const response = await signIn.email(parsed.data);
      if (response.error) {
        result = { message: response.error.message ?? auth_login_failed() };
        return;
      }
      if (!("twoFactorRedirect" in response.data)) {
        goto(callbackURL, { replaceState: true });
      }
    } catch (error) {
      result = { message: error instanceof Error ? error.message : auth_login_failed() };
    } finally {
      pending = false;
    }
  }
</script>

<AuthFrame title={auth_login()} description={auth_login_description()}>
  <form method="post" novalidate onsubmit={handleSubmit}>
    <SignInForm
      {result}
      {pending}
      links={{ signUp: localizeHref("/register"), forgotPassword: localizeHref("/forgot-password") }}
    >
      {#snippet fields(defaultFields)}
        <SocialProviders providers={data.providers} {callbackURL} onerror={(message) => (result = { message })} />
        {@render defaultFields()}
      {/snippet}
      {#snippet actions(defaultActions)}
        {@render defaultActions()}
        <AuthDivider label={brandkit_auth_or()} />
        <Button variant="outline" onclick={handlePasskeySignIn}>
          <KeyRound class="lucide size-4" aria-hidden="true" />
          {auth_passkey_button()}
        </Button>
      {/snippet}
    </SignInForm>
  </form>
</AuthFrame>
