<script lang="ts">
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { Textarea } from "@hmziqrs/brand-svelte/ui/textarea";
  import { tick } from "svelte";

  import { cn } from "#lib/utils.ts";

  interface Props {
    value: string;
    empty: string;
    label: string;
    onSave: (value: string) => void;
    display?: string;
    multiline?: boolean;
    class?: string;
  }

  let { value, empty, label, onSave, display = value, multiline = false, class: className }: Props = $props();

  let editing = $state(false);
  let draft = $state("");
  let field = $state<HTMLDivElement>();

  async function start() {
    draft = value;
    editing = true;
    await tick();
    field?.querySelector<HTMLElement>("input, textarea")?.focus();
  }

  function save() {
    if (!editing) return;
    editing = false;
    onSave(draft);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Enter" && (!multiline || event.metaKey || event.ctrlKey)) save();
  }
</script>

{#if editing}
  <div bind:this={field}>
    {#if multiline}
      <Textarea bind:value={draft} rows={3} aria-label={label} placeholder={empty} {onkeydown} onblur={save} />
    {:else}
      <Input bind:value={draft} aria-label={label} placeholder={empty} {onkeydown} onblur={save} />
    {/if}
  </div>
{:else}
  <button
    type="button"
    class={cn("block w-full cursor-text", className, !value && "text-muted-foreground")}
    onclick={start}
  >
    {value ? display : empty}
  </button>
{/if}
