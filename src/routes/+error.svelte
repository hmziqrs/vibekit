<script lang="ts">
  import NotFoundPage from "@hmziqrs/brand-svelte/blocks/content/not-found-page.svelte";
  import SiteLayout from "@hmziqrs/brand-svelte/blocks/site/site-layout.svelte";
  import StatusPanel from "@hmziqrs/brand-svelte/blocks/site/status-panel.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { page } from "$app/state";
  import SiteNavEnd from "#lib/app/site-nav-end.svelte";
  import SiteNavMenu from "#lib/app/site-nav-menu.svelte";
  import { notFoundPage } from "#lib/pages.ts";
  import { admin_access_required } from "#lib/paraglide/messages/admin_access_required.js";
  import { error_400_description } from "#lib/paraglide/messages/error_400_description.js";
  import { error_400_title } from "#lib/paraglide/messages/error_400_title.js";
  import { error_401_description } from "#lib/paraglide/messages/error_401_description.js";
  import { error_401_title } from "#lib/paraglide/messages/error_401_title.js";
  import { error_403_description } from "#lib/paraglide/messages/error_403_description.js";
  import { error_403_title } from "#lib/paraglide/messages/error_403_title.js";
  import { error_404_description } from "#lib/paraglide/messages/error_404_description.js";
  import { error_404_title } from "#lib/paraglide/messages/error_404_title.js";
  import { error_429_description } from "#lib/paraglide/messages/error_429_description.js";
  import { error_429_title } from "#lib/paraglide/messages/error_429_title.js";
  import { error_500_description } from "#lib/paraglide/messages/error_500_description.js";
  import { error_500_title } from "#lib/paraglide/messages/error_500_title.js";
  import { error_503_description } from "#lib/paraglide/messages/error_503_description.js";
  import { error_503_title } from "#lib/paraglide/messages/error_503_title.js";
  import { error_action_back } from "#lib/paraglide/messages/error_action_back.js";
  import { error_action_home } from "#lib/paraglide/messages/error_action_home.js";
  import { error_action_retry } from "#lib/paraglide/messages/error_action_retry.js";
  import { error_action_sign_in } from "#lib/paraglide/messages/error_action_sign_in.js";
  import { error_badge } from "#lib/paraglide/messages/error_badge.js";
  import { error_other_description } from "#lib/paraglide/messages/error_other_description.js";
  import { error_other_title } from "#lib/paraglide/messages/error_other_title.js";
  import { deLocalizeUrl, localizeHref } from "#lib/paraglide/runtime.js";
  import { homeHref, siteChrome } from "#lib/site-chrome.ts";

  const reload = () => location.reload();
  const back = () => history.back();

  const statuses: Record<number, { title: () => string; description: () => string }> = {
    400: { title: error_400_title, description: error_400_description },
    401: { title: error_401_title, description: error_401_description },
    403: { title: error_403_title, description: error_403_description },
    404: { title: error_404_title, description: error_404_description },
    429: { title: error_429_title, description: error_429_description },
    500: { title: error_500_title, description: error_500_description },
    503: { title: error_503_title, description: error_503_description },
  };

  const status = $derived(page.status);
  const config = $derived(statuses[status] ?? { title: error_other_title, description: error_other_description });
  const retryable = $derived(status === 429 || status === 500 || status === 503);
  const chrome = $derived(siteChrome());
  const adminDenied = $derived(status === 403 && deLocalizeUrl(page.url).pathname.startsWith("/admin"));
</script>

{#snippet navEnd()}<SiteNavEnd />{/snippet}
{#snippet navMenu()}<SiteNavMenu />{/snippet}

<SiteLayout
  head={{ theme: false, pathname: page.url.pathname, title: `${status} · ${config.title()}`, description: config.description(), noindex: true }}
  path={page.url.pathname}
  nav={{ ...chrome.nav, menu: navMenu }}
  footer={chrome.footer}
  nav-end={navEnd}
>
  {#if status === 404}
    <NotFoundPage data={notFoundPage()} />
  {:else}
    <div class="px-4 py-24">
      <StatusPanel title={adminDenied ? admin_access_required() : config.title()} lede={config.description()}>
        <p class="text-muted-foreground text-sm">{error_badge({ status })}</p>
        {#snippet actions()}
          {#if retryable}
            <Button onclick={reload}>{error_action_retry()}</Button>
            <Button href={homeHref()} variant="outline">{error_action_home()}</Button>
          {:else}
            <Button href={status === 401 ? localizeHref("/login") : homeHref()}>
              {status === 401 ? error_action_sign_in() : error_action_home()}
            </Button>
            <Button variant="outline" onclick={back}>{error_action_back()}</Button>
          {/if}
        {/snippet}
      </StatusPanel>
    </div>
  {/if}
</SiteLayout>
