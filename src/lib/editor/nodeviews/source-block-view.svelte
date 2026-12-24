<script lang="ts">
  import { editor_source_label } from "#lib/paraglide/messages/editor_source_label.js";
  import { editor_source_label_placeholder } from "#lib/paraglide/messages/editor_source_label_placeholder.js";
  import { editor_source_name } from "#lib/paraglide/messages/editor_source_name.js";
  import { editor_source_name_placeholder } from "#lib/paraglide/messages/editor_source_name_placeholder.js";
  import { editor_source_open } from "#lib/paraglide/messages/editor_source_open.js";
  import { editor_source_url } from "#lib/paraglide/messages/editor_source_url.js";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import ExternalLink from "@lucide/svelte/icons/external-link";

  interface Props {
    label: string;
    onUpdateAttrs: (attrs: Record<string, unknown>) => void;
    sourceName?: string;
    url?: string;
  }

  const URL_EXAMPLE = "https://...";

  let { label, onUpdateAttrs, sourceName, url }: Props = $props();

  function update(field: string, event: Event) {
    onUpdateAttrs({ [field]: (event.target as HTMLInputElement).value });
  }
</script>

<div class="source-block border-border rounded-card flex flex-col gap-2 border p-4" contenteditable="false">
  <Input
    value={label}
    aria-label={editor_source_label()}
    placeholder={editor_source_label_placeholder()}
    oninput={(event: Event) => update("label", event)}
  />
  <div class="flex gap-2">
    <Input
      class="flex-1"
      value={sourceName}
      aria-label={editor_source_name()}
      placeholder={editor_source_name_placeholder()}
      oninput={(event: Event) => update("sourceName", event)}
    />
    <div class="relative flex-1">
      <Input
        type="url"
        class="pe-8"
        value={url}
        aria-label={editor_source_url()}
        placeholder={URL_EXAMPLE}
        oninput={(event: Event) => update("url", event)}
      />
      {#if url}
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={editor_source_open()}
          class="text-muted-foreground hover:text-brand-ink absolute end-2 top-2"
        >
          <ExternalLink class="size-4" aria-hidden="true" />
        </a>
      {/if}
    </div>
  </div>
</div>
