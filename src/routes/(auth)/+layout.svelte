<script lang="ts">
  import SiteLayout from "@hmziqrs/brand-svelte/blocks/site/site-layout.svelte";

  import { page } from "$app/state";
  import SiteNavEnd from "#lib/app/site-nav-end.svelte";
  import SiteNavMenu from "#lib/app/site-nav-menu.svelte";
  import { auth_appeal_meta_title } from "#lib/paraglide/messages/auth_appeal_meta_title.js";
  import { auth_banned_meta_title } from "#lib/paraglide/messages/auth_banned_meta_title.js";
  import { auth_error_meta_title } from "#lib/paraglide/messages/auth_error_meta_title.js";
  import { auth_forgot_meta_title } from "#lib/paraglide/messages/auth_forgot_meta_title.js";
  import { auth_login_meta_title } from "#lib/paraglide/messages/auth_login_meta_title.js";
  import { auth_reactivate_meta_title } from "#lib/paraglide/messages/auth_reactivate_meta_title.js";
  import { auth_register_meta_title } from "#lib/paraglide/messages/auth_register_meta_title.js";
  import { auth_reset_meta_title } from "#lib/paraglide/messages/auth_reset_meta_title.js";
  import { auth_twofactor_meta_title } from "#lib/paraglide/messages/auth_twofactor_meta_title.js";
  import { auth_verify_meta_title } from "#lib/paraglide/messages/auth_verify_meta_title.js";
  import { siteChrome } from "#lib/site-chrome.ts";

  const { children } = $props();

  const titles: Record<string, () => string> = {
    "/(auth)/appeal": auth_appeal_meta_title,
    "/(auth)/auth-error": auth_error_meta_title,
    "/(auth)/banned": auth_banned_meta_title,
    "/(auth)/forgot-password": auth_forgot_meta_title,
    "/(auth)/login": auth_login_meta_title,
    "/(auth)/reactivate": auth_reactivate_meta_title,
    "/(auth)/register": auth_register_meta_title,
    "/(auth)/reset-password": auth_reset_meta_title,
    "/(auth)/two-factor": auth_twofactor_meta_title,
    "/(auth)/verify-email": auth_verify_meta_title,
  };

  const title = $derived(titles[page.route.id ?? ""]?.());
  const head = $derived({ theme: false, pathname: page.url.pathname, noindex: true, ...(title ? { title } : {}) });
  const chrome = $derived(siteChrome());
</script>

{#snippet navEnd()}<SiteNavEnd />{/snippet}
{#snippet navMenu()}<SiteNavMenu />{/snippet}

<SiteLayout {head} path={page.url.pathname} nav={{ ...chrome.nav, menu: navMenu }}
  footer={chrome.footer} rhythm="flush" nav-end={navEnd}>
  {@render children()}
</SiteLayout>
