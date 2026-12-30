<script lang="ts">
  import { error_404_description } from "#lib/paraglide/messages/error_404_description.js";
  import { error_404_title } from "#lib/paraglide/messages/error_404_title.js";
  import { error_500_description } from "#lib/paraglide/messages/error_500_description.js";
  import { error_500_title } from "#lib/paraglide/messages/error_500_title.js";
  import { error_503_description } from "#lib/paraglide/messages/error_503_description.js";
  import { error_503_title } from "#lib/paraglide/messages/error_503_title.js";
  import { shell_back_to_dashboard } from "#lib/paraglide/messages/shell_back_to_dashboard.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import { page } from "$app/state";

</script>

{#snippet actions()}
  <Button href={localizeHref("/app/dashboard")}>{shell_back_to_dashboard()}</Button>
{/snippet}

<ErrorState
  size="page"
  kind={page.status === 404 ? "not-found" : "failed"}
  title={page.status === 404
    ? error_404_title()
    : page.status === 503
      ? error_503_title()
      : error_500_title()}
  description={page.status === 404
    ? error_404_description()
    : page.status === 503
      ? error_503_description()
      : error_500_description()}
  {actions}
/>
