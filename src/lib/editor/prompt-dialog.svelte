<script lang="ts">
  import { admin_common_cancel } from "#lib/paraglide/messages/admin_common_cancel.js";
  import { admin_common_confirm } from "#lib/paraglide/messages/admin_common_confirm.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Dialog from "@hmziqrs/brand-svelte/ui/dialog";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { Label } from "@hmziqrs/brand-svelte/ui/label";

  import { answerPrompt, editorPrompt } from "#lib/editor/prompt.svelte.ts";

  const id = $props.id();
  let value = $state("");

  function close(result: string | null) {
    answerPrompt(result);
    value = "";
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    close(value);
  }
</script>

<Dialog.Root open={editorPrompt.request !== null} onOpenChange={(open) => !open && close(null)}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{editorPrompt.request?.title}</Dialog.Title>
    </Dialog.Header>
    <form onsubmit={submit} class="flex flex-col gap-4">
      <div class="flex flex-col gap-2">
        <Label for={id}>{editorPrompt.request?.label}</Label>
        <Input {id} bind:value />
      </div>
      <Dialog.Footer>
        <Button variant="outline" onclick={() => close(null)}>{admin_common_cancel()}</Button>
        <Button type="submit">{admin_common_confirm()}</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
