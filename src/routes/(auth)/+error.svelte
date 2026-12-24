<script lang="ts">
  import StatusPanel from "@hmziqrs/brand-svelte/blocks/site/status-panel.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { page } from "$app/state";
  import AuthFrame from "#lib/domains/auth/auth-frame.svelte";
  import { auth_back_to_login } from "#lib/paraglide/messages/auth_back_to_login.js";
  import { error_400_description } from "#lib/paraglide/messages/error_400_description.js";
  import { error_400_title } from "#lib/paraglide/messages/error_400_title.js";
  import { error_429_description } from "#lib/paraglide/messages/error_429_description.js";
  import { error_429_title } from "#lib/paraglide/messages/error_429_title.js";
  import { error_500_description } from "#lib/paraglide/messages/error_500_description.js";
  import { error_500_title } from "#lib/paraglide/messages/error_500_title.js";
  import { error_badge } from "#lib/paraglide/messages/error_badge.js";
  import { error_other_description } from "#lib/paraglide/messages/error_other_description.js";
  import { error_other_title } from "#lib/paraglide/messages/error_other_title.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  const statuses: Record<number, { title: () => string; description: () => string }> = {
    400: { title: error_400_title, description: error_400_description },
    429: { title: error_429_title, description: error_429_description },
    500: { title: error_500_title, description: error_500_description },
  };

  const status = $derived(page.status);
  const config = $derived(statuses[status] ?? { title: error_other_title, description: error_other_description });
</script>

<AuthFrame title={error_badge({ status })}>
  <StatusPanel as="h2" tone="destructive" title={config.title()} lede={config.description()}>
    {#snippet actions()}
      <Button href={localizeHref("/login")}>{auth_back_to_login()}</Button>
    {/snippet}
  </StatusPanel>
</AuthFrame>
