<script lang="ts">
  import Toaster from "@hmziqrs/brand-svelte/blocks/app/actions/toaster.svelte";
  import ConsentBanner from "@hmziqrs/brand-svelte/components/consent-banner.svelte";
  import ThemeInit from "@hmziqrs/brand-svelte/components/theme-init.svelte";
  import { setBrandSite } from "@hmziqrs/brand-svelte/site";
  import { QueryClientProvider } from "@tanstack/svelte-query";
  import { setContext } from "svelte";

  import { browser } from "$app/env";
  import { PUBLIC_FIREBASE_CONFIG } from "$app/env/public";
  import { goto, invalidate } from "$app/navigation";
  import { page } from "$app/state";
  import { signOut, useSession } from "#lib/auth-client.ts";
  import type { AuthContext } from "#lib/auth.svelte.ts";
  import { CHOICES_KEY, acceptConsent, declineConsent, initConsent } from "#lib/consent.svelte.ts";
  import { locales } from "#lib/paraglide/runtime.js";
  import { createQueryClient } from "#lib/query-client.ts";
  import { localeHref } from "#lib/site-chrome.ts";
  import site from "#lib/site.ts";
  import { useAnalytics } from "#lib/use-analytics.svelte.ts";
  import "#src/app.css";

  const { children } = $props();

  setBrandSite(site);
  if (browser) initConsent();

  const queryClient = createQueryClient();
  const session = useSession();
  const user = $derived(page.data.user ?? $session.data?.user ?? null);
  const isPending = $derived(browser && $session.isPending && !page.data.user);
  const isAdmin = $derived(user?.role === "admin");

  async function logout(redirectTo = "/") {
    await signOut();
    await invalidate("app:auth");
    await goto(redirectTo);
  }

  function saveConsent(allowed: string[]) {
    if (!allowed.includes("analytics")) {
      declineConsent();
      return;
    }
    acceptConsent();
    useAnalytics(PUBLIC_FIREBASE_CONFIG);
  }

  setContext("auth", {
    get isAdmin() {
      return isAdmin;
    },
    get isPending() {
      return isPending;
    },
    logout,
    get user() {
      return user;
    },
  } satisfies AuthContext);
</script>

<ThemeInit />
<QueryClientProvider client={queryClient}>
  {@render children()}
</QueryClientProvider>
{#if PUBLIC_FIREBASE_CONFIG}
  <ConsentBanner policy="/privacy" storageKey={CHOICES_KEY} onsave={saveConsent} />
{/if}
<Toaster />

<div class="hidden">
  {#each locales as locale (locale)}
    <a href={localeHref(page.url.pathname, locale)}>{locale}</a>
  {/each}
</div>
