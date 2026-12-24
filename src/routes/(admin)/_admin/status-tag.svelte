<script lang="ts">
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";

  import { toneFor } from "#src/routes/(admin)/_admin/tones.ts";

  let { status, label = status }: { status: string; label?: string } = $props();
</script>

{#if toneFor(status)}
  <Tag tone={toneFor(status)}>{label}</Tag>
{:else}
  <Tag variant="outline">{label}</Tag>
{/if}
