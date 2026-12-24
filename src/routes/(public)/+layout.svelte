<script lang="ts">
  import SiteLayout from "@hmziqrs/brand-svelte/blocks/site/site-layout.svelte";

  import { page } from "$app/state";
  import SiteNavEnd from "#lib/app/site-nav-end.svelte";
  import NewsletterSignup from "#lib/app/newsletter-signup.svelte";
  import { about_meta_description } from "#lib/paraglide/messages/about_meta_description.js";
  import { about_meta_title } from "#lib/paraglide/messages/about_meta_title.js";
  import { automation_meta_description } from "#lib/paraglide/messages/automation_meta_description.js";
  import { automation_meta_title } from "#lib/paraglide/messages/automation_meta_title.js";
  import { changelog_meta_description } from "#lib/paraglide/messages/changelog_meta_description.js";
  import { changelog_title } from "#lib/paraglide/messages/changelog_title.js";
  import { contact_meta_description } from "#lib/paraglide/messages/contact_meta_description.js";
  import { contact_meta_title } from "#lib/paraglide/messages/contact_meta_title.js";
  import { docs_meta_description } from "#lib/paraglide/messages/docs_meta_description.js";
  import { docs_meta_title } from "#lib/paraglide/messages/docs_meta_title.js";
  import { features_meta_title } from "#lib/paraglide/messages/features_meta_title.js";
  import { features_stack_line } from "#lib/paraglide/messages/features_stack_line.js";
  import { home_meta_title } from "#lib/paraglide/messages/home_meta_title.js";
  import { home_meta_description } from "#lib/paraglide/messages/home_meta_description.js";
  import { pricing_meta_description } from "#lib/paraglide/messages/pricing_meta_description.js";
  import { pricing_meta_title } from "#lib/paraglide/messages/pricing_meta_title.js";
  import { privacy_meta_description } from "#lib/paraglide/messages/privacy_meta_description.js";
  import { privacy_title_accent } from "#lib/paraglide/messages/privacy_title_accent.js";
  import { privacy_title_start } from "#lib/paraglide/messages/privacy_title_start.js";
  import { terms_meta_description } from "#lib/paraglide/messages/terms_meta_description.js";
  import { terms_title_accent } from "#lib/paraglide/messages/terms_title_accent.js";
  import { terms_title_start } from "#lib/paraglide/messages/terms_title_start.js";
  import { waitlist_description } from "#lib/paraglide/messages/waitlist_description.js";
  import { waitlist_title } from "#lib/paraglide/messages/waitlist_title.js";
  import { siteChrome } from "#lib/site-chrome.ts";

  import { pageHead } from "./head.ts";

  const { children } = $props();

  const META: Record<string, () => [title: string, description: string]> = {
    "/": () => [home_meta_title(), home_meta_description()],
    "/about": () => [about_meta_title(), about_meta_description()],
    "/changelog": () => [changelog_title(), changelog_meta_description()],
    "/contact": () => [contact_meta_title(), contact_meta_description()],
    "/docs": () => [docs_meta_title(), docs_meta_description()],
    "/docs/automation": () => [automation_meta_title(), automation_meta_description()],
    "/features": () => [features_meta_title(), features_stack_line()],
    "/pricing": () => [pricing_meta_title(), pricing_meta_description()],
    "/privacy": () => [`${privacy_title_start()}${privacy_title_accent()}`, privacy_meta_description()],
    "/terms": () => [`${terms_title_start()}${terms_title_accent()}`, terms_meta_description()],
    "/waitlist": () => [waitlist_title(), waitlist_description()],
  };
  const FLUSH = new Set(["/", "/contact"]);

  const route = $derived((page.route.id ?? "").replace("/(public)", "") || "/");
  const head = $derived.by(() => {
    const meta = META[route]?.();
    return meta ? pageHead(meta[0], meta[1], route) : {};
  });
  const chrome = $derived(siteChrome());
</script>

{#snippet navEnd()}<SiteNavEnd />{/snippet}

<SiteLayout
  head={{ ...head, theme: false, pathname: page.url.pathname }}
  path={page.url.pathname}
  rhythm={FLUSH.has(route) ? "flush" : "page"}
  nav={chrome.nav}
  footer={chrome.footer}
  nav-end={navEnd}
>
  {@render children()}
  <NewsletterSignup />
</SiteLayout>
