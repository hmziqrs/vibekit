<script lang="ts">
  import { admin_post_back_to_edit } from "#lib/paraglide/messages/admin_post_back_to_edit.js";
  import { admin_post_preview_failed } from "#lib/paraglide/messages/admin_post_preview_failed.js";
  import { admin_post_preview_mode } from "#lib/paraglide/messages/admin_post_preview_mode.js";
  import { admin_post_preview_unpublished } from "#lib/paraglide/messages/admin_post_preview_unpublished.js";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import Prose from "@hmziqrs/brand-svelte/blocks/site/prose.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import { sanitize } from "isomorphic-dompurify";
  import { onMount } from "svelte";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { highlightCodeBlocks, renderAndSanitize } from "#lib/markdown.ts";

  interface PreviewPost {
    contentBody: string | null;
    contentHtml: string | null;
    coverImageUrl: string | null;
    createdAt: Date | string | number;
    id: string;
    publishedAt: Date | string | number | null;
    title: string;
  }

  let { data }: { data: { post: PreviewPost } } = $props();

  let renderedHtml = $state("");
  let loading = $state(true);
  let errorMsg = $state("");

  const PURIFY_OPTS = {
    ADD_ATTR: ["target"],
    ALLOW_DATA_ATTR: false,
    FORBID_ATTR: ["formaction", "xlink:href", "data", "dynsrc", "lowsrc", "style"],
    FORBID_TAGS: ["button", "form", "input", "select", "style", "textarea"],
  };

  function sanitizeWithHighlight(html: string): string {
    return sanitize(highlightCodeBlocks(html), PURIFY_OPTS);
  }

  async function fromDocument(source: string): Promise<string> {
    const [{ generateHTML }, { default: StarterKit }, { default: Image }, { FigureImage }] = await Promise.all([
      import("@tiptap/html"),
      import("@tiptap/starter-kit"),
      import("@tiptap/extension-image"),
      import("#lib/editor/extensions/figure-image.svelte.ts"),
    ]);
    const raw = generateHTML(JSON.parse(source) as Record<string, unknown>, [StarterKit, Image, FigureImage]);
    return sanitizeWithHighlight(raw);
  }

  async function render(post: PreviewPost): Promise<string> {
    const source = post.contentBody?.trim();
    if (!source) return post.contentHtml ? sanitizeWithHighlight(post.contentHtml) : "";
    if (!source.startsWith("{")) return renderAndSanitize(source);
    try {
      return await fromDocument(source);
    } catch {
      return renderAndSanitize(source);
    }
  }

  onMount(async () => {
    try {
      renderedHtml = await render(data.post);
    } catch (error) {
      errorMsg = error instanceof Error ? error.message : admin_post_preview_failed();
    } finally {
      loading = false;
    }
  });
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
        <Button variant="outline" size="sm" href="/admin/blog/{data.post.id}/edit">{admin_post_back_to_edit()}</Button>
      {/snippet}
    </Notice>
    {#if loading}
      <Skeleton shape="text" lines={8} />
    {:else if errorMsg}
      <ErrorState size="section" title={errorMsg} />
    {:else}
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
          {@html renderedHtml}
        </Prose>
      </article>
    {/if}
  </div>
</AppPage>
