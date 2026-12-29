<script lang="ts">
  import LocalizedHead from "@hmziqrs/brand-svelte/components/localized-head.svelte";
  import SiteLayout from "@hmziqrs/brand-svelte/blocks/site/site-layout.svelte";

  import { page } from "$app/state";
  import SiteNavEnd from "#lib/app/site-nav-end.svelte";
  import SiteNavMenu from "#lib/app/site-nav-menu.svelte";
  import NewsletterSignup from "#lib/app/newsletter-signup.svelte";
  import { PUBLIC_PAGES } from "#lib/domains/site-index/pages.ts";
  import { siteChrome } from "#lib/site-chrome.ts";

  import { pageHead } from "./head.ts";

  const { children } = $props();

  const FLUSH = new Set(["/", "/contact"]);

  const route = $derived((page.route.id ?? "").replace("/(public)", "") || "/");
  const head = $derived.by(() => {
    const meta = PUBLIC_PAGES.find((entry) => entry.path === route)?.meta();
    return meta ? pageHead(meta[0], meta[1], route) : {};
  });
  const chrome = $derived(siteChrome());
</script>

{#snippet navEnd()}<SiteNavEnd />{/snippet}
{#snippet navMenu()}<SiteNavMenu />{/snippet}

<LocalizedHead path={page.url.pathname} canonical={false} />

<SiteLayout
  head={{ ...head, theme: false, pathname: page.url.pathname }}
  path={page.url.pathname}
  rhythm={FLUSH.has(route) ? "flush" : "page"}
  nav={{ ...chrome.nav, menu: navMenu }}
  footer={chrome.footer}
  nav-end={navEnd}
>
  {@render children()}
  <NewsletterSignup />
</SiteLayout>
