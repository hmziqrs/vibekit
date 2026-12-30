<script lang="ts">
  import { editor_preview_failed } from "#lib/paraglide/messages/editor_preview_failed.js";
  import { editor_preview_fetching } from "#lib/paraglide/messages/editor_preview_fetching.js";
  import { Spinner } from "@hmziqrs/brand-svelte/ui/spinner";

  interface Props {
    url: string;
    title: string;
    description: string;
    image: string;
    siteName: string;
    fetching: boolean;
    fetchError: boolean;
    onUpdateAttrs: (attrs: Record<string, unknown>) => void;
  }

  let {
    url,
    title = "",
    description = "",
    image = "",
    siteName = "",
    fetching = false,
    fetchError = false,
    onUpdateAttrs,
  }: Props = $props();

  const domain = $derived.by(() => {
    try {
      return new URL(url).hostname;
    } catch {
      return url;
    }
  });

  interface Preview {
    title?: string;
    description?: string;
    image?: string;
    siteName?: string;
  }

  async function load(target: string) {
    onUpdateAttrs({ fetching: true });
    try {
      const res = await fetch("/api/blog/link-preview", {
        body: JSON.stringify({ url: target }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as Preview;
      onUpdateAttrs({
        description: data.description ?? "",
        fetchError: false,
        fetching: false,
        image: data.image ?? "",
        siteName: data.siteName ?? "",
        title: data.title || domain,
      });
    } catch {
      onUpdateAttrs({ fetchError: true, fetching: false });
    }
  }

  $effect(() => {
    if (url && !fetching && !title && !fetchError) void load(url);
  });
</script>

<div class="border-border rounded-card my-4 overflow-hidden border" contenteditable="false">
  {#if fetching}
    <div class="flex items-center gap-3 p-4">
      <Spinner />
      <span class="text-muted-foreground text-xs">{editor_preview_fetching()}</span>
    </div>
  {:else if fetchError}
    <div class="p-4">
      <p class="text-destructive text-xs">{editor_preview_failed()}</p>
      <a href={url} target="_blank" rel="noopener noreferrer" class="text-brand-ink text-xs hover:underline">{url}</a>
    </div>
  {:else}
    <a href={url} target="_blank" rel="noopener noreferrer" class="hover:bg-muted flex">
      {#if image}
        <img src={image} alt="" class="size-24 shrink-0 object-cover" loading="lazy" />
      {/if}
      <div class="flex min-w-0 flex-col gap-1 p-3">
        <p class="truncate text-sm font-medium">{title || domain}</p>
        {#if description}
          <p class="text-muted-foreground line-clamp-2 text-xs">{description}</p>
        {/if}
        <p class="text-muted-foreground text-xs">{siteName || domain}</p>
      </div>
    </a>
  {/if}
</div>
