<script lang="ts">
  import { admin_common_cancel } from "#lib/paraglide/messages/admin_common_cancel.js";
  import { admin_impersonate_body } from "#lib/paraglide/messages/admin_impersonate_body.js";
  import { admin_impersonate_failed } from "#lib/paraglide/messages/admin_impersonate_failed.js";
  import { admin_impersonate_invalid } from "#lib/paraglide/messages/admin_impersonate_invalid.js";
  import { admin_impersonate_reason } from "#lib/paraglide/messages/admin_impersonate_reason.js";
  import { admin_impersonate_reason_placeholder } from "#lib/paraglide/messages/admin_impersonate_reason_placeholder.js";
  import { admin_impersonate_start } from "#lib/paraglide/messages/admin_impersonate_start.js";
  import { admin_impersonate_starting } from "#lib/paraglide/messages/admin_impersonate_starting.js";
  import { admin_impersonate_title } from "#lib/paraglide/messages/admin_impersonate_title.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Dialog from "@hmziqrs/brand-svelte/ui/dialog";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";

  import { attempt, send } from "#src/routes/(admin)/_admin/api.ts";
  import TextField from "#src/routes/(admin)/_admin/text-field.svelte";

  interface Props {
    target: { id: string; email: string } | null;
  }

  let { target = $bindable() }: Props = $props();
  let reason = $state("");
  let busy = $state(false);
  let error = $state("");

  function close() {
    target = null;
    reason = "";
    error = "";
  }

  async function start() {
    if (!target || !reason.trim()) return;
    const { id } = target;
    busy = true;
    error = await attempt(async () => {
      const data = await send<{ sessionToken?: string; targetUser?: { email?: string; name?: string } }>(
        `/api/admin/users/${id}/impersonate`,
        "POST",
        admin_impersonate_failed(),
        { reason: reason.trim() },
      );
      if (!data.sessionToken || !data.targetUser) throw new Error(admin_impersonate_invalid());
      sessionStorage.setItem(
        "impersonation",
        JSON.stringify({
          adminEmail: "",
          sessionToken: data.sessionToken,
          targetEmail: data.targetUser.email ?? "",
          targetName: data.targetUser.name ?? "",
        }),
      );
      window.location.assign(localizeHref("/app/dashboard"));
    });
    if (error) busy = false;
  }
</script>

<Dialog.Root open={target !== null} onOpenChange={(open) => !open && close()}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{admin_impersonate_title()}</Dialog.Title>
      <Dialog.Description>{admin_impersonate_body({ email: target?.email ?? "" })}</Dialog.Description>
    </Dialog.Header>
    {#if error}
      <Notice tone="destructive" title={error} />
    {/if}
    <TextField
      id="impersonate-reason"
      label={admin_impersonate_reason()}
      placeholder={admin_impersonate_reason_placeholder()}
      multiline
      disabled={busy}
      bind:value={reason}
    />
    <Dialog.Footer>
      <Button variant="outline" disabled={busy} onclick={close}>{admin_common_cancel()}</Button>
      <Button disabled={busy || !reason.trim()} onclick={start}>
        {busy ? admin_impersonate_starting() : admin_impersonate_start()}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
