<script lang="ts">
  import { admin_error_back } from "#lib/paraglide/messages/admin_error_back.js";
  import { admin_error_forbidden_body } from "#lib/paraglide/messages/admin_error_forbidden_body.js";
  import { admin_error_forbidden_title } from "#lib/paraglide/messages/admin_error_forbidden_title.js";
  import { admin_error_missing_body } from "#lib/paraglide/messages/admin_error_missing_body.js";
  import { admin_error_missing_title } from "#lib/paraglide/messages/admin_error_missing_title.js";
  import { admin_error_server_body } from "#lib/paraglide/messages/admin_error_server_body.js";
  import { admin_error_server_title } from "#lib/paraglide/messages/admin_error_server_title.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { page } from "$app/state";

  const copy = $derived.by(() => {
    if (page.status === 403) {
      return { kind: "denied" as const, title: admin_error_forbidden_title(), description: admin_error_forbidden_body() };
    }
    if (page.status === 404) {
      return { kind: "not-found" as const, title: admin_error_missing_title(), description: admin_error_missing_body() };
    }
    return { kind: "failed" as const, title: admin_error_server_title(), description: admin_error_server_body() };
  });
</script>

<ErrorState size="page" kind={copy.kind} title={copy.title} description={copy.description}>
  {#snippet actions()}
    <Button href={localizeHref("/admin/dashboard")}>{admin_error_back()}</Button>
  {/snippet}
</ErrorState>
