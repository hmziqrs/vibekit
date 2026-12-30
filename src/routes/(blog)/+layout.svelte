<script lang="ts">
  import NewsletterBand from "@hmziqrs/brand-svelte/blocks/sections/newsletter-band.svelte";
  import SiteLayout from "@hmziqrs/brand-svelte/blocks/site/site-layout.svelte";
  import LocalizedHead from "@hmziqrs/brand-svelte/components/localized-head.svelte";
  import NewsletterForm from "@hmziqrs/brand-svelte/components/newsletter-form.svelte";
  import { ogLocaleTag } from "@hmziqrs/brand-core/head";
  import { stripLocale } from "@hmziqrs/brand-core/i18n/routing";
  import { QueryClientProvider } from "@tanstack/svelte-query";

  import { page } from "$app/state";
  import SiteNavEnd from "#lib/app/site-nav-end.svelte";
  import SiteNavMenu from "#lib/app/site-nav-menu.svelte";
  import NewsletterSignup from "#lib/app/newsletter-signup.svelte";
  import { blog_newsletter_title } from "#lib/paraglide/messages/blog_newsletter_title.js";
  import { baseLocale, locales } from "#lib/paraglide/runtime.js";
  import { sharedQueryClient } from "#lib/query-client.ts";
  import { siteChrome } from "#lib/site-chrome.ts";

  const { children } = $props();
  const queryClient = sharedQueryClient();

  const READING_ROUTES = new Set(["/(blog)/blog/[slug]", "/(blog)/blog/series/[slug]"]);
  const isPost = $derived(page.route.id === "/(blog)/blog/[slug]");
  const path = $derived(stripLocale(page.url.pathname, locales, baseLocale));
  const syndicated = $derived(isPost && Boolean(page.data.head?.canonical));
  const singleLanguage = $derived({
    canonical: page.data.head?.canonical ?? path,
    locale: ogLocaleTag(baseLocale),
    alternateLocales: [],
  });
  const head = $derived({ ...page.data.head, ...(isPost ? singleLanguage : {}) });
  const chrome = $derived(siteChrome());
</script>

{#snippet navEnd()}<SiteNavEnd />{/snippet}
{#snippet navMenu()}<SiteNavMenu />{/snippet}

{#if !syndicated}
  <LocalizedHead {path} locales={isPost ? [baseLocale] : locales} canonical={false} />
{/if}

<SiteLayout
  head={{ ...head, theme: false, pathname: page.url.pathname }}
  path={page.url.pathname}
  rhythm={isPost ? "flush" : "page"}
  nav={{ ...chrome.nav, menu: navMenu }}
  footer={chrome.footer}
  mainClassName="user-content"
  nav-end={navEnd}
>
  <QueryClientProvider client={queryClient}>
    {@render children()}
  </QueryClientProvider>
  {#if READING_ROUTES.has(page.route.id ?? "")}
    <NewsletterSignup />
  {:else}
    <NewsletterBand title={blog_newsletter_title()}>
      {#snippet actions()}
        <NewsletterForm config={{ action: "/api/newsletter/subscribe", mode: "json" }} />
      {/snippet}
    </NewsletterBand>
  {/if}
</SiteLayout>
