<script lang="ts">
  import * as Dialog from "@hmziqrs/brand-svelte/ui/dialog";
  import { Kbd, KbdGroup } from "@hmziqrs/brand-svelte/ui/kbd";

  import { formatShortcut, getShortcuts } from "#lib/keyboard.svelte.ts";
  import { shortcuts_close } from "#lib/paraglide/messages/shortcuts_close.js";
  import { shortcuts_help } from "#lib/paraglide/messages/shortcuts_help.js";
  import { shortcuts_navigate } from "#lib/paraglide/messages/shortcuts_navigate.js";
  import { shortcuts_open_search } from "#lib/paraglide/messages/shortcuts_open_search.js";
  import { shortcuts_select } from "#lib/paraglide/messages/shortcuts_select.js";
  import { shortcuts_title } from "#lib/paraglide/messages/shortcuts_title.js";

  let { open = $bindable(false) }: { open?: boolean } = $props();

  const modifier = () => (navigator.platform.includes("Mac") ? "⌘" : "Ctrl");
  const builtIn = [
    { label: shortcuts_open_search, keys: ["k"], withModifier: true },
    { label: shortcuts_close, keys: ["Esc"], withModifier: false },
    { label: shortcuts_navigate, keys: ["↑", "↓"], withModifier: false },
    { label: shortcuts_select, keys: ["Enter"], withModifier: false },
    { label: shortcuts_help, keys: ["/"], withModifier: true },
  ];
</script>

<Dialog.Root bind:open>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{shortcuts_title()}</Dialog.Title>
    </Dialog.Header>
    <dl class="flex flex-col gap-2">
      {#each builtIn as shortcut (shortcut.label)}
        <div class="flex items-center justify-between gap-4">
          <dt class="text-muted-foreground">{shortcut.label()}</dt>
          <dd dir="ltr">
            <KbdGroup>
              {#if shortcut.withModifier}<Kbd>{modifier()}</Kbd>{/if}
              {#each shortcut.keys as key (key)}<Kbd>{key}</Kbd>{/each}
            </KbdGroup>
          </dd>
        </div>
      {/each}
      {#each getShortcuts() as entry (entry.description)}
        <div class="flex items-center justify-between gap-4">
          <dt class="text-muted-foreground">{entry.description}</dt>
          <dd dir="ltr"><Kbd>{formatShortcut(entry)}</Kbd></dd>
        </div>
      {/each}
    </dl>
  </Dialog.Content>
</Dialog.Root>
