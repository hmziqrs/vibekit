<script lang="ts">
  import * as Breadcrumb from "@hmziqrs/brand-svelte/ui/breadcrumb";

  import { shell_breadcrumb } from "#lib/paraglide/messages/shell_breadcrumb.js";

  let { crumbs }: { crumbs: { label: string; href?: string }[] } = $props();
</script>

<Breadcrumb.Root aria-label={shell_breadcrumb()}>
  <Breadcrumb.List>
    {#each crumbs as crumb, at (at)}
      <Breadcrumb.Item>
        {#if crumb.href && at < crumbs.length - 1}
          <Breadcrumb.Link href={crumb.href}>{crumb.label}</Breadcrumb.Link>
        {:else}
          <Breadcrumb.Page>{crumb.label}</Breadcrumb.Page>
        {/if}
      </Breadcrumb.Item>
      {#if at < crumbs.length - 1}<Breadcrumb.Separator />{/if}
    {/each}
  </Breadcrumb.List>
</Breadcrumb.Root>
