<script lang="ts">
  import type { SlashMenuItem } from "#lib/editor/slash-items.ts";
  import { cn } from "#lib/utils.ts";

  interface Props {
    items: SlashMenuItem[];
    selectedIndex: number;
    onSelect: (item: SlashMenuItem) => void;
    onHover: (index: number) => void;
  }

  let { items, selectedIndex, onSelect, onHover }: Props = $props();
</script>

{#if items.length > 0}
  <div
    class="slash-menu border-border bg-popover rounded-overlay shadow-overlay absolute z-50 max-h-64 w-64 overflow-y-auto border"
    role="listbox"
  >
    {#each items as item, index (item.label)}
      <button
        type="button"
        role="option"
        aria-selected={index === selectedIndex}
        class={cn(
          "flex w-full flex-col items-start px-3 py-2 text-start",
          index === selectedIndex ? "bg-muted text-foreground" : "text-muted-foreground",
        )}
        onmouseenter={() => onHover(index)}
        onmousedown={(event) => {
          event.preventDefault();
          onSelect(item);
        }}
      >
        <span class="text-sm font-medium">{item.label}</span>
        <span class="text-muted-foreground text-xs">{item.description}</span>
      </button>
    {/each}
  </div>
{/if}
