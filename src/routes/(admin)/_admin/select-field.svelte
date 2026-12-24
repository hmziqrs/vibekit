<script lang="ts">
  import { Label } from "@hmziqrs/brand-svelte/ui/label";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";

  interface Props {
    label: string;
    value: string;
    options: readonly { value: string; label: string }[];
    onChange: (value: string) => void;
    hideLabel?: boolean;
  }

  let { label, value, options, onChange, hideLabel = false }: Props = $props();
  const id = $props.id();
</script>

<div class="flex flex-col gap-2">
  <Label for={id} class={hideLabel ? "sr-only" : undefined}>{label}</Label>
  <div class="relative">
    <select
      {id}
      {value}
      onchange={(event) => onChange(event.currentTarget.value)}
      class="border-border bg-background text-foreground rounded-control shadow-raised focus-visible:border-ring focus-visible:ring-ring/50 h-8 w-full appearance-none border ps-3 pe-8 text-sm outline-none focus-visible:ring-3"
    >
      {#each options as option (option.value)}
        <option value={option.value}>{option.label}</option>
      {/each}
    </select>
    <ChevronDown class="lucide text-muted-foreground pointer-events-none absolute end-2 top-2 size-4" aria-hidden="true" />
  </div>
</div>
