<script lang="ts">
  import AppShell from "@hmziqrs/brand-svelte/blocks/app/shell/app-shell.svelte";
  import LocaleSwitcher from "@hmziqrs/brand-svelte/components/locale-switcher.svelte";
  import NavBar from "@hmziqrs/brand-svelte/components/nav-bar.svelte";
  import SiteFooter from "@hmziqrs/brand-svelte/components/site-footer.svelte";

  import { PUBLIC_FIREBASE_CONFIG } from "$app/env/public";
  import { page } from "$app/state";
  import AccountMenu from "#lib/app/account-menu.svelte";
  import { adminNav } from "#lib/app/nav.ts";
  import { siteChrome } from "#lib/site-chrome.ts";
  import { useAnalytics } from "#lib/use-analytics.svelte.ts";

  const { children } = $props();

  useAnalytics(PUBLIC_FIREBASE_CONFIG);
  const chrome = $derived(siteChrome());
</script>

<svelte:head>
  <meta name="robots" content="noindex,nofollow" />
</svelte:head>

<div class="admin-frame bg-background text-foreground flex flex-col">
  <NavBar {...chrome.nav} />
  <AppShell nav={adminNav()} currentPath={page.url.pathname}>
    {#snippet account()}
      <AccountMenu />
      <LocaleSwitcher path={page.url.pathname} />
    {/snippet}
    {@render children()}
  </AppShell>
  <SiteFooter {...chrome.footer} />
</div>

<style>
  .admin-frame :global([data-slot="sidebar-container"]) {
    top: var(--nav-h, 3.5rem);
    height: calc(100svh - var(--nav-h, 3.5rem));
  }
</style>
