<script lang="ts">
  import Toaster from "@hmziqrs/brand-svelte/blocks/app/actions/toaster.svelte";
  import ConsentBanner from "@hmziqrs/brand-svelte/components/consent-banner.svelte";
  import ThemeInit from "@hmziqrs/brand-svelte/components/theme-init.svelte";
  import { setBrandSite } from "@hmziqrs/brand-svelte/site";
  import { onMount, setContext } from "svelte";

  import { browser } from "$app/env";
  import { PUBLIC_FIREBASE_CONFIG } from "$app/env/public";
  import { afterNavigate, goto, invalidate } from "$app/navigation";
  import { page } from "$app/state";
  import { startAnalytics, trackPage } from "#lib/analytics.svelte.ts";
  import { endSession, watchSession, type AuthContext, type SessionSnapshot } from "#lib/auth.svelte.ts";
  import { CHOICES_KEY, acceptConsent, declineConsent, initConsent, onConsentChange } from "#lib/consent.svelte.ts";
  import { pageViewOf } from "#lib/page-view.ts";
  import { locales, localizeHref } from "#lib/paraglide/runtime.js";
  import { localeHref } from "#lib/site-chrome.ts";
  import site from "#lib/site.ts";
  import "#src/app.css";

  const { children } = $props();

  const image = site.og?.image;
  setBrandSite({ ...site, og: { ...site.og, image: image && { ...image, src: localizeHref(image.src) } } });
  if (browser) {
    initConsent();
    onConsentChange(() => void startAnalytics(PUBLIC_FIREBASE_CONFIG));
  }

  afterNavigate(() => {
    const { referrer, title } = document;
    trackPage(pageViewOf({ referrer, routeId: page.route.id, title, url: new URL(location.href) }));
    void startAnalytics(PUBLIC_FIREBASE_CONFIG);
  });

  let session = $state.raw<SessionSnapshot>({ isPending: true, user: null });
  const user = $derived(page.data.user ?? session.user);
  const isPending = $derived(browser && session.isPending && !page.data.user);
  const isAdmin = $derived(user?.role === "admin");

  onMount(() => {
    const watching = watchSession((next) => (session = next));
    return () => void watching.then((stop) => stop());
  });

  async function logout(redirectTo: string) {
    await endSession();
    await invalidate("app:auth");
    await goto(redirectTo);
  }

  function saveConsent(allowed: string[]) {
    if (allowed.includes("analytics")) acceptConsent();
    else declineConsent();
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
{@render children()}
{#if PUBLIC_FIREBASE_CONFIG}
  <ConsentBanner policy={localizeHref("/privacy")} storageKey={CHOICES_KEY} onsave={saveConsent} />
{/if}
<Toaster />

<div class="hidden">
  {#each locales as locale (locale)}
    <a href={localeHref(page.url.pathname, locale)}>{locale}</a>
  {/each}
</div>
