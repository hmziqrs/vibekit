<script lang="ts">
  import { account_log_out } from "#lib/paraglide/messages/account_log_out.js";
  import { account_signing_out } from "#lib/paraglide/messages/account_signing_out.js";
  import { home_meta_description } from "#lib/paraglide/messages/home_meta_description.js";
  import { shell_accept_terms } from "#lib/paraglide/messages/shell_accept_terms.js";
  import { shell_accepting } from "#lib/paraglide/messages/shell_accepting.js";
  import { shell_impersonating } from "#lib/paraglide/messages/shell_impersonating.js";
  import { shell_search_open } from "#lib/paraglide/messages/shell_search_open.js";
  import { shell_stop_impersonating } from "#lib/paraglide/messages/shell_stop_impersonating.js";
  import { shell_stop_failed } from "#lib/paraglide/messages/shell_stop_failed.js";
  import { shell_stopping } from "#lib/paraglide/messages/shell_stopping.js";
  import { shell_terms_updated } from "#lib/paraglide/messages/shell_terms_updated.js";
  import { site_footer_terms } from "#lib/paraglide/messages/site_footer_terms.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { Kbd } from "@hmziqrs/brand-svelte/ui/kbd";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import NavBar from "@hmziqrs/brand-svelte/components/nav-bar.svelte";
  import SiteFooter from "@hmziqrs/brand-svelte/components/site-footer.svelte";
  import LocaleSwitcher from "@hmziqrs/brand-svelte/components/locale-switcher.svelte";
  import AppShell from "@hmziqrs/brand-svelte/blocks/app/shell/app-shell.svelte";
  import SiteHead from "@hmziqrs/brand-svelte/blocks/site/site-head.svelte";
  import Search from "@lucide/svelte/icons/search";
  import { QueryClientProvider } from "@tanstack/svelte-query";
  import { getContext } from "svelte";

  import { dev } from "$app/env";
  import { page } from "$app/state";
  import AnnouncementBanner from "#lib/app/announcement-banner.svelte";
  import { localizedNav, workspaceNav } from "#lib/app/nav.ts";
  import { pageTitle } from "#lib/app/page-title.ts";
  import NotificationBell from "#lib/app/notification-bell.svelte";
  import SearchDialog from "#lib/app/search-dialog.svelte";
  import ShortcutsHelp from "#lib/app/shortcuts-help.svelte";
  import { createSignOut, type AuthContext } from "#lib/auth.svelte.ts";
  import { initWebVitals, markWebVitals } from "#lib/performance.svelte.ts";
  import { sharedQueryClient } from "#lib/query-client.ts";
  import { siteChrome } from "#lib/site-chrome.ts";
  import site from "#lib/site.ts";

  const { children, data } = $props();
  const queryClient = sharedQueryClient();
  const auth = getContext<AuthContext>("auth");
  const signOut = createSignOut(auth);
  let searchOpen = $state(false);
  let shortcutsOpen = $state(false);
  let stoppingImpersonation = $state(false);
  let needsTermsAcceptance = $state(false);
  let acceptingTerms = $state(false);

  $effect(() => {
    if (!page.data?.user) return;
    fetch("/api/terms/status")
      .then(async (r) => (r.ok ? ((await r.json()) as { needsAcceptance?: boolean }) : null))
      .then((status) => {
        if (status) needsTermsAcceptance = status.needsAcceptance ?? false;
      })
      .catch(() => {});
  });

  async function acceptTerms() {
    acceptingTerms = true;
    try {
      const res = await fetch("/api/terms/accept", { method: "POST" });
      if (res.ok) needsTermsAcceptance = false;
    } catch {
      needsTermsAcceptance = true;
    } finally {
      acceptingTerms = false;
    }
  }

  const impersonationInfo = $derived.by(() => {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem("impersonation");
    if (!raw) return null;
    try {
      return JSON.parse(raw) as { sessionToken: string; targetEmail: string; targetName: string };
    } catch {
      return null;
    }
  });

  let stopFailed = $state(false);

  async function stopImpersonation() {
    if (!impersonationInfo) return;
    stoppingImpersonation = true;
    stopFailed = false;
    const response = await fetch(`/api/admin/users/${impersonationInfo.sessionToken}/stop-impersonate`, {
      body: JSON.stringify({ sessionToken: impersonationInfo.sessionToken }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    }).catch(() => undefined);
    if (!response || response.status >= 500) {
      stoppingImpersonation = false;
      stopFailed = true;
      return;
    }
    sessionStorage.removeItem("impersonation");
    window.location.assign(localizeHref("/admin/users"));
  }

  function handleShortcuts(event: KeyboardEvent) {
    if (!(event.metaKey || event.ctrlKey)) return;
    if (event.key === "k") {
      event.preventDefault();
      searchOpen = true;
    } else if (event.key === "/") {
      event.preventDefault();
      shortcutsOpen = true;
    }
  }

  $effect(() => {
    if (!dev) return;
    initWebVitals();
    return markWebVitals();
  });
  const chrome = $derived(siteChrome());
  const nav = $derived(workspaceNav(auth.user));
  const section = $derived(typeof page.data.title === "string" ? page.data.title : pageTitle(nav, page.url.pathname));
</script>

<SiteHead description={home_meta_description()} theme={false} noindex pathname={page.url.pathname} title={[section, site.name].filter(Boolean).join(" · ")} />

<svelte:head>
  {#if data.vapidPublicKey}
    <meta name="vapid-key" content={data.vapidPublicKey} />
  {/if}
</svelte:head>

<svelte:window onkeydown={handleShortcuts} />

<QueryClientProvider client={queryClient}>
  <div class="flex flex-col bg-background text-foreground">
    <NavBar {...chrome.nav} />
    <SearchDialog bind:open={searchOpen} />
    <ShortcutsHelp bind:open={shortcutsOpen} />

    {#snippet topbar()}
      <Button variant="outline" size="sm" aria-label={shell_search_open()} onclick={() => (searchOpen = true)}>
        <Search class="lucide" aria-hidden="true" />
        <span class="hidden sm:inline">{shell_search_open()}</span>
        <Kbd class="hidden sm:inline-flex">⌘K</Kbd>
      </Button>
      <NotificationBell />
    {/snippet}

    {#snippet account()}
      {#if auth.user}
        <div class="min-w-0 px-2">
          <p class="truncate text-sm font-medium"><bdi>{auth.user.name}</bdi></p>
          <p class="truncate text-xs text-muted-foreground"><bdi>{auth.user.email}</bdi></p>
        </div>
      {/if}
      <Button variant="ghost" size="sm" onclick={signOut.run} disabled={signOut.pending}>
        {signOut.pending ? account_signing_out() : account_log_out()}
      </Button>
      <LocaleSwitcher path={page.url.pathname} />
    {/snippet}

    <AppShell nav={localizedNav(nav)} currentPath={page.url.pathname} {topbar} {account}>
      {#if impersonationInfo}
        <div class="px-4 pt-4 md:px-8">
          <Notice
            tone="warning"
            title={shell_impersonating({ name: impersonationInfo.targetName || impersonationInfo.targetEmail })}
          >
            {#snippet actions()}
              <Button size="sm" variant="outline" onclick={stopImpersonation} disabled={stoppingImpersonation}>
                {stoppingImpersonation ? shell_stopping() : shell_stop_impersonating()}
              </Button>
            {/snippet}
          </Notice>
          <p role="alert" class="mt-2 text-sm text-destructive empty:hidden">{stopFailed ? shell_stop_failed() : ""}</p>
        </div>
      {/if}
      {#if needsTermsAcceptance}
        <div class="px-4 pt-4 md:px-8">
          <Notice tone="info" title={shell_terms_updated()}>
            {#snippet actions()}
              <Button size="sm" variant="link" href={localizeHref("/terms")} target="_blank">{site_footer_terms()}</Button>
              <Button size="sm" onclick={acceptTerms} disabled={acceptingTerms}>
                {acceptingTerms ? shell_accepting() : shell_accept_terms()}
              </Button>
            {/snippet}
          </Notice>
        </div>
      {/if}
      <AnnouncementBanner />
      {@render children()}
    </AppShell>
    <SiteFooter {...chrome.footer} />
  </div>
</QueryClientProvider>

<style>
  :global([data-slot="app-shell"]) {
    position: relative;
  }

  :global([data-slot="app-shell"] [data-slot="sidebar-container"]) {
    position: absolute;
    height: auto;
  }

  :global([data-slot="app-shell"] [data-slot="sidebar-container"] [data-slot="sidebar-inner"]) {
    position: sticky;
    top: var(--nav-h, 0px);
    height: calc(100svh - var(--nav-h, 0px));
  }

  :global([data-slot="app-shell"] [data-slot="sidebar-inset"] > header) {
    top: var(--nav-h, 0px);
  }
</style>
