<script lang="ts">
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as DropdownMenu from "@hmziqrs/brand-svelte/ui/dropdown-menu";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import { getContext } from "svelte";

  import { createSignOut, type AuthContext } from "#lib/auth.svelte.ts";
  import { account_get_started } from "#lib/paraglide/messages/account_get_started.js";
  import { account_log_in } from "#lib/paraglide/messages/account_log_in.js";
  import { account_log_out } from "#lib/paraglide/messages/account_log_out.js";
  import { account_menu_label } from "#lib/paraglide/messages/account_menu_label.js";
  import { account_signing_out } from "#lib/paraglide/messages/account_signing_out.js";
  import { nav_admin } from "#lib/paraglide/messages/nav_admin.js";
  import { nav_app_dashboard } from "#lib/paraglide/messages/nav_app_dashboard.js";
  import { nav_app_settings } from "#lib/paraglide/messages/nav_app_settings.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  const auth = getContext<AuthContext>("auth");
  const signOut = createSignOut(auth);
</script>

{#if auth.isPending}
  <Skeleton class="h-8 w-24" />
{:else if auth.user}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger>
      {#snippet child({ props })}
        <Button {...props} variant="ghost" size="sm" aria-label={account_menu_label()} disabled={signOut.pending}>
          <span class="max-w-32 truncate"><bdi>{auth.user?.name ?? auth.user?.email}</bdi></span>
          <ChevronDown class="lucide size-3" aria-hidden="true" />
        </Button>
      {/snippet}
    </DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" class="w-48">
      <DropdownMenu.Item>
        {#snippet child({ props })}<a {...props} href={localizeHref("/app")}>{nav_app_dashboard()}</a>{/snippet}
      </DropdownMenu.Item>
      <DropdownMenu.Item>
        {#snippet child({ props })}<a {...props} href={localizeHref("/app/settings")}>{nav_app_settings()}</a>{/snippet}
      </DropdownMenu.Item>
      {#if auth.isAdmin}
        <DropdownMenu.Item>
          {#snippet child({ props })}<a {...props} href={localizeHref("/admin/dashboard")}>{nav_admin()}</a>{/snippet}
        </DropdownMenu.Item>
      {/if}
      <DropdownMenu.Separator />
      <DropdownMenu.Item onSelect={signOut.run} disabled={signOut.pending}>
        {signOut.pending ? account_signing_out() : account_log_out()}
      </DropdownMenu.Item>
    </DropdownMenu.Content>
  </DropdownMenu.Root>
{:else}
  <Button href={localizeHref("/login")} variant="ghost" size="sm" class="hidden @5xl:inline-flex">{account_log_in()}</Button>
  <Button href={localizeHref("/register")} variant="outline" size="sm">{account_get_started()}</Button>
{/if}
