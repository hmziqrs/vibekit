<script lang="ts">
  import SiteLayout from "@hmziqrs/brand-svelte/blocks/site/site-layout.svelte";

  import { page } from "$app/state";
  import SiteNavEnd from "#lib/app/site-nav-end.svelte";
  import SiteNavMenu from "#lib/app/site-nav-menu.svelte";
  import { auth_appeal_description } from "#lib/paraglide/messages/auth_appeal_description.js";
  import { auth_appeal_meta_title } from "#lib/paraglide/messages/auth_appeal_meta_title.js";
  import { auth_banned_body } from "#lib/paraglide/messages/auth_banned_body.js";
  import { auth_banned_meta_title } from "#lib/paraglide/messages/auth_banned_meta_title.js";
  import { auth_error_description } from "#lib/paraglide/messages/auth_error_description.js";
  import { auth_error_meta_title } from "#lib/paraglide/messages/auth_error_meta_title.js";
  import { auth_forgot_description } from "#lib/paraglide/messages/auth_forgot_description.js";
  import { auth_forgot_meta_title } from "#lib/paraglide/messages/auth_forgot_meta_title.js";
  import { auth_login_description } from "#lib/paraglide/messages/auth_login_description.js";
  import { auth_login_meta_title } from "#lib/paraglide/messages/auth_login_meta_title.js";
  import { auth_reactivate_description } from "#lib/paraglide/messages/auth_reactivate_description.js";
  import { auth_reactivate_meta_title } from "#lib/paraglide/messages/auth_reactivate_meta_title.js";
  import { auth_register_description } from "#lib/paraglide/messages/auth_register_description.js";
  import { auth_register_meta_title } from "#lib/paraglide/messages/auth_register_meta_title.js";
  import { auth_reset_description } from "#lib/paraglide/messages/auth_reset_description.js";
  import { auth_reset_meta_title } from "#lib/paraglide/messages/auth_reset_meta_title.js";
  import { auth_twofactor_meta_title } from "#lib/paraglide/messages/auth_twofactor_meta_title.js";
  import { auth_twofactor_totp_description } from "#lib/paraglide/messages/auth_twofactor_totp_description.js";
  import { auth_verify_description } from "#lib/paraglide/messages/auth_verify_description.js";
  import { auth_verify_meta_title } from "#lib/paraglide/messages/auth_verify_meta_title.js";
  import { siteChrome } from "#lib/site-chrome.ts";

  const { children } = $props();

  const pages: Record<string, { title: () => string; description: () => string }> = {
    "/(auth)/appeal": { title: auth_appeal_meta_title, description: auth_appeal_description },
    "/(auth)/auth-error": { title: auth_error_meta_title, description: auth_error_description },
    "/(auth)/banned": { title: auth_banned_meta_title, description: auth_banned_body },
    "/(auth)/forgot-password": { title: auth_forgot_meta_title, description: auth_forgot_description },
    "/(auth)/login": { title: auth_login_meta_title, description: auth_login_description },
    "/(auth)/reactivate": { title: auth_reactivate_meta_title, description: auth_reactivate_description },
    "/(auth)/register": { title: auth_register_meta_title, description: auth_register_description },
    "/(auth)/reset-password": { title: auth_reset_meta_title, description: auth_reset_description },
    "/(auth)/two-factor": { title: auth_twofactor_meta_title, description: auth_twofactor_totp_description },
    "/(auth)/verify-email": { title: auth_verify_meta_title, description: auth_verify_description },
  };

  const copy = $derived(pages[page.route.id ?? ""]);
  const head = $derived({
    theme: false,
    pathname: page.url.pathname,
    noindex: true,
    ...(copy ? { title: copy.title(), description: copy.description() } : {}),
  });
  const chrome = $derived(siteChrome());
</script>

{#snippet navEnd()}<SiteNavEnd />{/snippet}
{#snippet navMenu()}<SiteNavMenu />{/snippet}

<SiteLayout {head} path={page.url.pathname} nav={{ ...chrome.nav, menu: navMenu }}
  footer={chrome.footer} rhythm="flush" nav-end={navEnd}>
  {@render children()}
</SiteLayout>
