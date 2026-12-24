<script lang="ts">
  import type { HTMLSelectAttributes } from "svelte/elements";

  let {
    options,
    value = $bindable(""),
    ...rest
  }: HTMLSelectAttributes & { options: { value: string; label: string; disabled?: boolean }[]; value?: string } =
    $props();
</script>

<select
  bind:value
  class="h-9 w-full rounded-control border border-input bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
  {...rest}
>
  {#each options as option (option.value)}
    <option value={option.value} disabled={option.disabled}>{option.label}</option>
  {/each}
</select>
