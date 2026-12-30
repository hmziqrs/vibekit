<script lang="ts">
  import AppShell from "@hmziqrs/brand-svelte/blocks/app/shell/app-shell.svelte";
  import SiteHead from "@hmziqrs/brand-svelte/blocks/site/site-head.svelte";
  import LocaleSwitcher from "@hmziqrs/brand-svelte/components/locale-switcher.svelte";
  import NavBar from "@hmziqrs/brand-svelte/components/nav-bar.svelte";
  import SiteFooter from "@hmziqrs/brand-svelte/components/site-footer.svelte";
  import { QueryClientProvider } from "@tanstack/svelte-query";

  import { page } from "$app/state";
  import AccountMenu from "#lib/app/account-menu.svelte";
  import { adminNav, localizedNav } from "#lib/app/nav.ts";
  import { pageTitle } from "#lib/app/page-title.ts";
  import { home_meta_description } from "#lib/paraglide/messages/home_meta_description.js";
  import { nav_admin } from "#lib/paraglide/messages/nav_admin.js";
  import { sharedQueryClient } from "#lib/query-client.ts";
  import { siteChrome } from "#lib/site-chrome.ts";
  import site from "#lib/site.ts";

  const { children } = $props();
  const queryClient = sharedQueryClient();

  const chrome = $derived(siteChrome());
  const nav = $derived(adminNav());
  const title = $derived([pageTitle(nav, page.url.pathname), nav_admin(), site.name].filter(Boolean).join(" · "));
</script>

<SiteHead description={home_meta_description()} theme={false} noindex pathname={page.url.pathname} {title} />

<QueryClientProvider client={queryClient}>
  <div class="admin-frame bg-background text-foreground flex flex-col">
    <NavBar {...chrome.nav} />
    <AppShell nav={localizedNav(nav)} currentPath={page.url.pathname}>
      {#snippet account()}
        <AccountMenu />
        <LocaleSwitcher path={page.url.pathname} />
      {/snippet}
      {@render children()}
    </AppShell>
    <SiteFooter {...chrome.footer} />
  </div>
</QueryClientProvider>

<style>
  .admin-frame :global([data-slot="sidebar-container"]) {
    top: var(--nav-h, 3.5rem);
    height: calc(100svh - var(--nav-h, 3.5rem));
  }
</style>
