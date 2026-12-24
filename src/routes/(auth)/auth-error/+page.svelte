<script lang="ts">
  import StatusPanel from "@hmziqrs/brand-svelte/blocks/site/status-panel.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { page } from "$app/state";
  import AuthFrame from "#lib/domains/auth/auth-frame.svelte";
  import { auth_back_to_login } from "#lib/paraglide/messages/auth_back_to_login.js";
  import { auth_error_callback } from "#lib/paraglide/messages/auth_error_callback.js";
  import { auth_error_credential_account_not_found } from "#lib/paraglide/messages/auth_error_credential_account_not_found.js";
  import { auth_error_description } from "#lib/paraglide/messages/auth_error_description.js";
  import { auth_error_invalid_credentials } from "#lib/paraglide/messages/auth_error_invalid_credentials.js";
  import { auth_error_invalid_verification } from "#lib/paraglide/messages/auth_error_invalid_verification.js";
  import { auth_error_session_expired } from "#lib/paraglide/messages/auth_error_session_expired.js";
  import { auth_error_status_title } from "#lib/paraglide/messages/auth_error_status_title.js";
  import { auth_error_title } from "#lib/paraglide/messages/auth_error_title.js";
  import { auth_error_unauthorized } from "#lib/paraglide/messages/auth_error_unauthorized.js";
  import { auth_error_unknown } from "#lib/paraglide/messages/auth_error_unknown.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  const ERROR_MAP: Record<string, () => string> = {
    callback: auth_error_callback,
    credential_account_not_found: auth_error_credential_account_not_found,
    invalid_credentials: auth_error_invalid_credentials,
    invalid_verification: auth_error_invalid_verification,
    session_expired: auth_error_session_expired,
    unauthorized: auth_error_unauthorized,
  };

  const code = $derived(page.url.searchParams.get("error") ?? "");
  const errorMessage = $derived(Object.hasOwn(ERROR_MAP, code) ? ERROR_MAP[code]?.() : undefined);
</script>

<AuthFrame title={auth_error_title()} description={auth_error_description()}>
  <StatusPanel
    as="h2"
    tone="destructive"
    title={auth_error_status_title()}
    lede={errorMessage ?? auth_error_unknown()}
  >
    {#snippet actions()}
      <Button href={localizeHref("/login")}>{auth_back_to_login()}</Button>
    {/snippet}
  </StatusPanel>
</AuthFrame>
