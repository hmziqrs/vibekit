<script lang="ts">
  import NewsletterBand from "@hmziqrs/brand-svelte/blocks/sections/newsletter-band.svelte";
  import SiteLayout from "@hmziqrs/brand-svelte/blocks/site/site-layout.svelte";
  import NewsletterForm from "@hmziqrs/brand-svelte/components/newsletter-form.svelte";

  import { page } from "$app/state";
  import SiteNavEnd from "#lib/app/site-nav-end.svelte";
  import NewsletterSignup from "#lib/app/newsletter-signup.svelte";
  import { blog_newsletter_title } from "#lib/paraglide/messages/blog_newsletter_title.js";
  import { blog_site_title } from "#lib/paraglide/messages/blog_site_title.js";
  import { siteChrome } from "#lib/site-chrome.ts";

  const { children } = $props();

  const READING_ROUTES = new Set(["/(blog)/blog/[slug]", "/(blog)/blog/series/[slug]"]);
  const isPost = $derived(page.route.id === "/(blog)/blog/[slug]");
  const chrome = $derived(siteChrome());
</script>

<svelte:head>
  <link rel="alternate" type="application/rss+xml" title={blog_site_title()} href="/blog/feed.xml" />
</svelte:head>

{#snippet navEnd()}<SiteNavEnd />{/snippet}

<SiteLayout
  head={{ ...page.data.head, theme: false, pathname: page.url.pathname }}
  path={page.url.pathname}
  rhythm={isPost ? "flush" : "page"}
  nav={chrome.nav}
  footer={chrome.footer}
  mainClassName="user-content"
  nav-end={navEnd}
>
  {@render children()}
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
