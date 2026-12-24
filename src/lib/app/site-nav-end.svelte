<script lang="ts">
  import LocaleSwitcher from "@hmziqrs/brand-svelte/components/locale-switcher.svelte";

  import { page } from "$app/state";
  import AccountMenu from "#lib/app/account-menu.svelte";

  const fullPath = $derived.by(() => {
    try {
      return `${page.url.pathname}${page.url.search}${page.url.hash}`;
    } catch {
      // why: SvelteKit throws on url.search while prerendering, and prerendered entries have no query string.
      return page.url.pathname;
    }
  });
</script>

<LocaleSwitcher path={fullPath} />
<AccountMenu />
