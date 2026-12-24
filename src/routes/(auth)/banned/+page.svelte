<script lang="ts">
  import StatusPanel from "@hmziqrs/brand-svelte/blocks/site/status-panel.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { page } from "$app/state";
  import AuthFrame from "#lib/domains/auth/auth-frame.svelte";
  import { auth_appeal_title } from "#lib/paraglide/messages/auth_appeal_title.js";
  import { auth_back_to_login } from "#lib/paraglide/messages/auth_back_to_login.js";
  import { auth_banned_appeal_hint } from "#lib/paraglide/messages/auth_banned_appeal_hint.js";
  import { auth_banned_body } from "#lib/paraglide/messages/auth_banned_body.js";
  import { auth_banned_reason } from "#lib/paraglide/messages/auth_banned_reason.js";
  import { auth_banned_status } from "#lib/paraglide/messages/auth_banned_status.js";
  import { auth_banned_title } from "#lib/paraglide/messages/auth_banned_title.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  const reason = $derived(page.url.searchParams.get("reason") ?? "");
  const email = $derived(page.url.searchParams.get("email") ?? "");
</script>

<AuthFrame title={auth_banned_title()}>
  <StatusPanel as="h2" tone="destructive" title={auth_banned_status()} lede={auth_banned_body()}>
    {#if reason}
      <p class="text-sm break-words">{auth_banned_reason({ reason })}</p>
    {/if}
    {#if email}
      <p class="text-sm text-muted-foreground">{auth_banned_appeal_hint()}</p>
    {/if}
    {#snippet actions()}
      {#if email}
        <Button href={localizeHref(`/appeal?email=${encodeURIComponent(email)}`)}>{auth_appeal_title()}</Button>
      {/if}
      <Button variant="outline" href={localizeHref("/login")}>{auth_back_to_login()}</Button>
    {/snippet}
  </StatusPanel>
</AuthFrame>
