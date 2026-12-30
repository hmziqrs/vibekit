<script lang="ts">
  import { admin_post_back_to_edit } from "#lib/paraglide/messages/admin_post_back_to_edit.js";
  import { admin_post_preview_mode } from "#lib/paraglide/messages/admin_post_preview_mode.js";
  import { admin_post_preview_unpublished } from "#lib/paraglide/messages/admin_post_preview_unpublished.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import Prose from "@hmziqrs/brand-svelte/blocks/site/prose.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { formatDate } from "#lib/i18n.svelte.ts";

  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<AppPage>
  <div class="flex flex-col gap-6">
      <AppPageHeader
        title={data.post.title}
        description={formatDate(data.post.publishedAt ?? data.post.createdAt, {
          year: "numeric",
          month: "long",
          day: "numeric",
        })}
      />
    <Notice tone="warning" title={admin_post_preview_mode()}>
      <p>{admin_post_preview_unpublished()}</p>
      {#snippet actions()}
        <Button variant="outline" size="sm" href={localizeHref(`/admin/blog/${data.post.id}/edit`)}>{admin_post_back_to_edit()}</Button>
      {/snippet}
    </Notice>
    <article class="flex flex-col gap-6">
      {#if data.post.coverImageUrl}
        <img
          src={data.post.coverImageUrl}
          alt={data.post.title}
          class="border-border rounded-card w-full border"
          loading="lazy"
        />
      {/if}
      <Prose size="page">
        {@html data.post.contentHtml}
      </Prose>
    </article>
  </div>
</AppPage>
