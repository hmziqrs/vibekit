<script lang="ts">
  import PageTrail from "#lib/app/page-trail.svelte";
  import { nav_admin_blog } from "#lib/paraglide/messages/nav_admin_blog.js";
  import { admin_common_saving } from "#lib/paraglide/messages/admin_common_saving.js";
  import { admin_common_slug } from "#lib/paraglide/messages/admin_common_slug.js";
  import { admin_common_title } from "#lib/paraglide/messages/admin_common_title.js";
  import { admin_post_content } from "#lib/paraglide/messages/admin_post_content.js";
  import { admin_post_create_failed } from "#lib/paraglide/messages/admin_post_create_failed.js";
  import { admin_post_excerpt } from "#lib/paraglide/messages/admin_post_excerpt.js";
  import { admin_post_new_title } from "#lib/paraglide/messages/admin_post_new_title.js";
  import { admin_post_save_draft } from "#lib/paraglide/messages/admin_post_save_draft.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { goto } from "$app/navigation";
  import ImageUpload from "#lib/app/image-upload.svelte";
  import ArticleEditor from "#lib/editor/article-editor.svelte";
  import { clearDraft } from "#lib/editor/utils/draft-recovery.ts";
  import { postFieldsSchema } from "#lib/domains/blog/contract.ts";
  import { attempt, send } from "#src/routes/(admin)/_admin/api.ts";
  import TextField from "#src/routes/(admin)/_admin/text-field.svelte";

  const NEW_DRAFT = "new-post";
  let title = $state("");
  let slug = $state("");
  let excerpt = $state("");
  let contentBody = $state("");
  let coverImageUrl = $state("");
  let saving = $state(false);
  let errors = $state<Record<string, string>>({});
  let serverError = $state("");

  function generateSlug() {
    slug = title
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/g, "-")
      .replaceAll(/^-|-$/g, "");
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    errors = {};
    serverError = "";
    const result = postFieldsSchema.safeParse({
      contentBody: contentBody || undefined,
      coverImageUrl: coverImageUrl || undefined,
      excerpt: excerpt || undefined,
      slug,
      status: "draft",
      title,
    });
    if (!result.success) {
      errors = Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]));
      return;
    }
    saving = true;
    serverError = await attempt(async () => {
      const data = await send<{ id: string }>("/api/blog", "POST", admin_post_create_failed(), {
        contentBody,
        coverImageUrl: coverImageUrl || undefined,
        excerpt,
        slug,
        status: "draft",
        title,
      });
      clearDraft(NEW_DRAFT);
      await goto(localizeHref(`/admin/blog/${data.id}/edit`));
    });
    saving = false;
  }
</script>

<AppPage>
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_post_new_title()} />
    <PageTrail crumbs={[{ label: nav_admin_blog(), href: localizeHref("/admin/blog") }, { label: admin_post_new_title() }]} />
    <form onsubmit={handleSubmit} class="flex flex-col gap-6" novalidate>
      {#if serverError}
        <Notice tone="destructive" title={serverError} />
      {/if}
      <TextField id="title" label={admin_common_title()} bind:value={title} oninput={generateSlug} error={errors["title"]} />
      <TextField id="slug" label={admin_common_slug()} bind:value={slug} error={errors["slug"]} />
      <TextField id="excerpt" label={admin_post_excerpt()} bind:value={excerpt} error={errors["excerpt"]} />
      <ImageUpload
        currentUrl={coverImageUrl}
        onUpload={(url: string) => (coverImageUrl = url)}
        onRemove={() => (coverImageUrl = "")}
      />
      {#if errors["coverImageUrl"]}
        <p class="text-destructive text-sm">{errors["coverImageUrl"]}</p>
      {/if}
      <div class="flex flex-col gap-2">
        <p class="text-sm font-medium">{admin_post_content()}</p>
        <div id="content-editor">
          <ArticleEditor draftId={NEW_DRAFT} onUpdate={(payload) => (contentBody = JSON.stringify(payload.json))} />
        </div>
        {#if errors["contentBody"]}
          <p class="text-destructive text-sm">{errors["contentBody"]}</p>
        {/if}
      </div>
      <Button type="submit" class="self-start" disabled={saving}>
        {saving ? admin_common_saving() : admin_post_save_draft()}
      </Button>
    </form>
  </div>
</AppPage>
