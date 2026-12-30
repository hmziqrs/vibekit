<script lang="ts">
  import LocalizedHead from "@hmziqrs/brand-svelte/components/localized-head.svelte";
  import SiteLayout from "@hmziqrs/brand-svelte/blocks/site/site-layout.svelte";

  import { page } from "$app/state";
  import SiteNavEnd from "#lib/app/site-nav-end.svelte";
  import SiteNavMenu from "#lib/app/site-nav-menu.svelte";
  import NewsletterSignup from "#lib/app/newsletter-signup.svelte";
  import { PUBLIC_PAGES } from "#lib/domains/site-index/pages.ts";
  import { homeStructuredData } from "#lib/domains/site-index/structured-data.ts";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import { siteChrome } from "#lib/site-chrome.ts";

  import { pageHead, twinLinks } from "./head.ts";

  const { children } = $props();

  const FLUSH = new Set(["/", "/contact"]);

  const route = $derived((page.route.id ?? "").replace("/(public)", "") || "/");
  const head = $derived.by(() => {
    const entry = PUBLIC_PAGES.find((candidate) => candidate.path === route);
    if (!entry) return {};
    const [title, description] = entry.meta();
    const twins = entry.twin?.includes(getLocale()) ? { twins: twinLinks(page.url.pathname) } : {};
    const data = route === "/" ? { structuredData: homeStructuredData(description, getLocale()) } : {};
    return { ...pageHead(title, description, route), ...twins, ...data };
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
