<script lang="ts">
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { Label } from "@hmziqrs/brand-svelte/ui/label";
  import { Textarea } from "@hmziqrs/brand-svelte/ui/textarea";

  import { seo_canonical_label } from "#lib/paraglide/messages/seo_canonical_label.js";
  import { seo_description_label } from "#lib/paraglide/messages/seo_description_label.js";
  import { seo_heading } from "#lib/paraglide/messages/seo_heading.js";
  import { seo_image_label } from "#lib/paraglide/messages/seo_image_label.js";
  import { seo_preview } from "#lib/paraglide/messages/seo_preview.js";
  import { seo_title_label } from "#lib/paraglide/messages/seo_title_label.js";
  import { seo_untitled } from "#lib/paraglide/messages/seo_untitled.js";

  interface Props {
    seoTitle?: string
    seoDescription?: string
    canonicalUrl?: string
    ogImageUrl?: string
    articleTitle: string
    siteOrigin: string
    onUpdate: (field: string, value: string) => void
  }

  let {
    seoTitle = '',
    seoDescription = '',
    canonicalUrl = '',
    ogImageUrl = '',
    articleTitle,
    siteOrigin,
    onUpdate,
  }: Props = $props()

  const IMAGE_PLACEHOLDER = "https://...";
  let titleLength = $derived(seoTitle.length)
  let descLength = $derived(seoDescription.length)
  function getTitleGuidance(len: number): string {
    if (len === 0) return ''
    if (len <= 60) return 'text-success'
    return 'text-warning'
  }

  function getDescGuidance(len: number): string {
    if (len === 0) return ''
    if (len <= 160) return 'text-success'
    return 'text-warning'
  }

  let titleGuidance = $derived(getTitleGuidance(titleLength))
  let descGuidance = $derived(getDescGuidance(descLength))
</script>

<div class="flex flex-col gap-4">
  <h3 class="text-sm font-medium text-muted-foreground">{seo_heading()}</h3>

  <div class="flex flex-col gap-1">
    <Label for="seo-title">
      {seo_title_label()}
      {#if titleLength > 0}<span class={titleGuidance} dir="ltr">({titleLength}/60)</span>{/if}
    </Label>
    <Input
      id="seo-title"
      value={seoTitle}
      placeholder={articleTitle}
      oninput={(e) => onUpdate("seoTitle", e.currentTarget.value)}
    />
  </div>

  <div class="flex flex-col gap-1">
    <Label for="seo-desc">
      {seo_description_label()}
      {#if descLength > 0}<span class={descGuidance} dir="ltr">({descLength}/160)</span>{/if}
    </Label>
    <Textarea
      id="seo-desc"
      rows={3}
      value={seoDescription}
      oninput={(e) => onUpdate("seoDescription", e.currentTarget.value)}
    />
  </div>

  <div class="flex flex-col gap-1">
    <Label for="canonical">{seo_canonical_label()}</Label>
    <Input
      id="canonical"
      type="url"
      dir="ltr"
      value={canonicalUrl}
      placeholder={`${siteOrigin}/blog/...`}
      oninput={(e) => onUpdate("canonicalUrl", e.currentTarget.value)}
    />
  </div>

  <div class="flex flex-col gap-1">
    <Label for="og-image">{seo_image_label()}</Label>
    <Input
      id="og-image"
      type="url"
      dir="ltr"
      value={ogImageUrl}
      placeholder={IMAGE_PLACEHOLDER}
      oninput={(e) => onUpdate("ogImageUrl", e.currentTarget.value)}
    />
  </div>

  <div class="flex flex-col gap-2 rounded-card border p-3">
    <p class="text-sm font-medium text-muted-foreground">{seo_preview()}</p>
    <div class="flex flex-col gap-1 rounded-card-inner bg-card p-2">
      <p class="truncate text-sm font-medium">{seoTitle || articleTitle || seo_untitled()}</p>
      <p class="truncate text-xs text-muted-foreground" dir="ltr">{siteOrigin}</p>
      {#if seoDescription}<p class="line-clamp-2 text-xs text-muted-foreground">{seoDescription}</p>{/if}
    </div>
  </div>
</div>
