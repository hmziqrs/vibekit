<script lang="ts">
  import PageTrail from "#lib/app/page-trail.svelte";
  import { nav_admin_blog } from "#lib/paraglide/messages/nav_admin_blog.js";
  import { admin_common_slug } from "#lib/paraglide/messages/admin_common_slug.js";
  import { admin_common_title } from "#lib/paraglide/messages/admin_common_title.js";
  import { admin_media_title } from "#lib/paraglide/messages/admin_media_title.js";
  import { admin_post_content } from "#lib/paraglide/messages/admin_post_content.js";
  import { admin_post_edit_title } from "#lib/paraglide/messages/admin_post_edit_title.js";
  import { admin_post_excerpt } from "#lib/paraglide/messages/admin_post_excerpt.js";
  import { admin_post_metadata } from "#lib/paraglide/messages/admin_post_metadata.js";
  import { admin_post_panels } from "#lib/paraglide/messages/admin_post_panels.js";
  import { admin_post_seo } from "#lib/paraglide/messages/admin_post_seo.js";
  import { admin_post_toc } from "#lib/paraglide/messages/admin_post_toc.js";
  import { admin_post_update_failed } from "#lib/paraglide/messages/admin_post_update_failed.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import TabStrip from "@hmziqrs/brand-svelte/components/tab-strip.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import type { Editor } from "@tiptap/core";
  import { untrack } from "svelte";

  import ArticleSearch from "#lib/app/article-search.svelte";
  import ImageUpload from "#lib/app/image-upload.svelte";
  import MediaLibrary from "#lib/app/media-library.svelte";
  import SeoPanel from "#lib/app/seo-panel.svelte";
  import TocPanel from "#lib/app/toc-panel.svelte";
  import ArticleEditor from "#lib/editor/article-editor.svelte";
  import PostActions from "#src/routes/(admin)/_admin/post-actions.svelte";
  import { PostForm, type PostData } from "#src/routes/(admin)/_admin/post-form.svelte.ts";
  import PostTaxonomy from "#src/routes/(admin)/_admin/post-taxonomy.svelte";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";
  import TextField from "#src/routes/(admin)/_admin/text-field.svelte";

  let { data }: { data: PostData } = $props();

  const form = untrack(() => new PostForm(data));
  let editor = $state<Editor | null>(null);
  let wrapper = $state<HTMLDivElement>();
  let showMediaLibrary = $state(false);
  let showArticleSearch = $state(false);
  let activeTab = $state("metadata");

  $effect(() => {
    const element = wrapper;
    if (!element) return undefined;
    const open = () => (showArticleSearch = true);
    element.addEventListener("open-article-search", open);
    return () => element.removeEventListener("open-article-search", open);
  });

  function parseContent(raw: string): object | string | null {
    const trimmed = raw.trim();
    if (!trimmed.startsWith("{")) return trimmed || null;
    try {
      return JSON.parse(trimmed) as object;
    } catch {
      return trimmed;
    }
  }

  const initialContent = parseContent(untrack(() => form.contentBody));

  function updateSeo(field: string, value: string) {
    if (field === "seoTitle") form.seoTitle = value;
    else if (field === "seoDescription") form.seoDescription = value;
    else if (field === "canonicalUrl") form.canonicalUrl = value;
    else if (field === "ogImageUrl") form.ogImageUrl = value;
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    void form.save(admin_post_update_failed());
  }

  const tabs = $derived([
    { value: "metadata", label: admin_post_metadata() },
    { value: "seo", label: admin_post_seo() },
    { value: "toc", label: admin_post_toc() },
  ]);
</script>

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_post_edit_title()} />
    <PageTrail crumbs={[{ label: nav_admin_blog(), href: localizeHref("/admin/blog") }, { label: admin_post_edit_title() }]} />
    <div><StatusTag status={data.post.status} /></div>
    <form onsubmit={submit} class="flex flex-col gap-6" novalidate>
      {#if form.error}
        <Notice tone="destructive" title={form.error} />
      {/if}
      <div class="flex flex-col gap-6 lg:flex-row">
        <div class="flex min-w-0 flex-1 flex-col gap-6">
          <TextField id="title" label={admin_common_title()} bind:value={form.title} error={form.errors["title"]} />
          <TextField id="slug" label={admin_common_slug()} bind:value={form.slug} error={form.errors["slug"]} />
          <TextField id="excerpt" label={admin_post_excerpt()} bind:value={form.excerpt} error={form.errors["excerpt"]} />
          <ImageUpload
            currentUrl={form.coverImageUrl}
            onUpload={(url: string) => (form.coverImageUrl = url)}
            onRemove={() => (form.coverImageUrl = "")}
          />
          {#if form.errors["coverImageUrl"]}
            <p class="text-destructive text-sm">{form.errors["coverImageUrl"]}</p>
          {/if}
          <div class="flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <p class="text-sm font-medium">{admin_post_content()}</p>
              <Button variant="ghost" size="sm" onclick={() => (showMediaLibrary = true)}>{admin_media_title()}</Button>
            </div>
            <div id="content-editor" bind:this={wrapper}>
              <ArticleEditor
                content={initialContent}
                draftId={form.id}
                draftBase={form.baseUpdatedAt}
                onUpdate={(payload) => (form.contentBody = JSON.stringify(payload.json))}
                onReady={(ready) => (editor = ready)}
              />
            </div>
            {#if form.errors["contentBody"]}
              <p class="text-destructive text-sm">{form.errors["contentBody"]}</p>
            {/if}
          </div>
          <PostActions {form} status={data.post.status} />
        </div>
        <aside class="flex flex-col gap-4 lg:w-72">
          <TabStrip
            driver="pressed"
            label={admin_post_panels()}
            items={tabs}
            value={activeTab}
            onvaluechange={(value: string) => (activeTab = value)}
          />
          {#if activeTab === "metadata"}
            <PostTaxonomy {form} />
          {:else if activeTab === "toc"}
            <TocPanel {editor} />
          {:else}
            <SeoPanel
              seoTitle={form.seoTitle}
              seoDescription={form.seoDescription}
              canonicalUrl={form.canonicalUrl}
              ogImageUrl={form.ogImageUrl}
              articleTitle={form.title}
              siteOrigin={typeof window !== "undefined" ? window.location.origin : ""}
              onUpdate={updateSeo}
            />
          {/if}
        </aside>
      </div>
    </form>
  </div>
</AppPage>

{#if showMediaLibrary && editor}
  <MediaLibrary {editor} onClose={() => (showMediaLibrary = false)} />
{/if}
{#if showArticleSearch && editor}
  <ArticleSearch {editor} onClose={() => (showArticleSearch = false)} />
{/if}
