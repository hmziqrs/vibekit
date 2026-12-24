<script lang="ts">
  import { editor_block_timeline } from "#lib/paraglide/messages/editor_block_timeline.js";
  import { editor_timeline_add } from "#lib/paraglide/messages/editor_timeline_add.js";
  import { editor_timeline_description } from "#lib/paraglide/messages/editor_timeline_description.js";
  import { editor_timeline_remove } from "#lib/paraglide/messages/editor_timeline_remove.js";
  import { editor_timeline_time } from "#lib/paraglide/messages/editor_timeline_time.js";
  import { editor_timeline_time_placeholder } from "#lib/paraglide/messages/editor_timeline_time_placeholder.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import Plus from "@lucide/svelte/icons/plus";
  import Trash2 from "@lucide/svelte/icons/trash-2";

  interface TimelineEntry {
    text: string;
    time: string;
  }

  interface Props {
    entries: TimelineEntry[];
    onUpdateAttrs: (attrs: Record<string, unknown>) => void;
  }

  let { entries, onUpdateAttrs }: Props = $props();

  function update(next: TimelineEntry[]) {
    entries = next;
    onUpdateAttrs({ entries: next });
  }

  function addEntry() {
    update([...entries, { text: "", time: "" }]);
  }

  function removeEntry(index: number) {
    update(entries.filter((_, i) => i !== index));
  }

  function updateEntry(index: number, field: keyof TimelineEntry, event: Event) {
    const { value } = event.target as HTMLInputElement;
    update(entries.map((entry, i) => (i === index ? { ...entry, [field]: value } : entry)));
  }
</script>

<div class="timeline-block border-border rounded-card flex flex-col gap-2 border p-4" contenteditable="false">
  <div class="text-sm font-semibold">{editor_block_timeline()}</div>
  {#each entries as entry, index (index)}
    <div class="flex items-center gap-2">
      <Input
        class="w-24 shrink-0"
        value={entry.time}
        aria-label={editor_timeline_time()}
        placeholder={editor_timeline_time_placeholder()}
        oninput={(event: Event) => updateEntry(index, "time", event)}
      />
      <span class="text-muted-foreground">—</span>
      <Input
        class="flex-1"
        value={entry.text}
        aria-label={editor_timeline_description()}
        placeholder={editor_timeline_description()}
        oninput={(event: Event) => updateEntry(index, "text", event)}
      />
      <Button variant="ghost" size="icon-sm" onclick={() => removeEntry(index)} aria-label={editor_timeline_remove()}>
        <Trash2 class="size-4" aria-hidden="true" />
      </Button>
    </div>
  {/each}
  <Button variant="ghost" size="sm" class="self-start" onclick={addEntry}>
    <Plus class="size-4" aria-hidden="true" />
    <span>{editor_timeline_add()}</span>
  </Button>
</div>
