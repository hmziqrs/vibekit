<script lang="ts">
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { getContext } from "svelte";

  import type { AuthContext } from "#lib/auth.svelte.ts";
  import { account_log_in } from "#lib/paraglide/messages/account_log_in.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  const auth = getContext<AuthContext>("auth");
</script>

{#if !auth.isPending && !auth.user}
  <Button href={localizeHref("/login")} variant="outline" class="mx-2">{account_log_in()}</Button>
{/if}
