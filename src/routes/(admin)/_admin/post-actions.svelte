<script lang="ts">
  import { admin_common_cancel } from "#lib/paraglide/messages/admin_common_cancel.js";
  import { admin_common_delete } from "#lib/paraglide/messages/admin_common_delete.js";
  import { admin_common_saving } from "#lib/paraglide/messages/admin_common_saving.js";
  import { admin_post_archive_body } from "#lib/paraglide/messages/admin_post_archive_body.js";
  import { admin_post_archive_failed } from "#lib/paraglide/messages/admin_post_archive_failed.js";
  import { admin_post_archive_title } from "#lib/paraglide/messages/admin_post_archive_title.js";
  import { admin_post_cancel_schedule } from "#lib/paraglide/messages/admin_post_cancel_schedule.js";
  import { admin_post_cancel_schedule_failed } from "#lib/paraglide/messages/admin_post_cancel_schedule_failed.js";
  import { admin_post_delete_body } from "#lib/paraglide/messages/admin_post_delete_body.js";
  import { admin_post_preview } from "#lib/paraglide/messages/admin_post_preview.js";
  import { admin_post_publish } from "#lib/paraglide/messages/admin_post_publish.js";
  import { admin_post_publish_at } from "#lib/paraglide/messages/admin_post_publish_at.js";
  import { admin_post_publish_failed } from "#lib/paraglide/messages/admin_post_publish_failed.js";
  import { admin_post_save_changes } from "#lib/paraglide/messages/admin_post_save_changes.js";
  import { admin_post_schedule } from "#lib/paraglide/messages/admin_post_schedule.js";
  import { admin_post_schedule_body } from "#lib/paraglide/messages/admin_post_schedule_body.js";
  import { admin_post_schedule_failed } from "#lib/paraglide/messages/admin_post_schedule_failed.js";
  import { admin_post_schedule_title } from "#lib/paraglide/messages/admin_post_schedule_title.js";
  import { admin_post_unpublish } from "#lib/paraglide/messages/admin_post_unpublish.js";
  import { admin_post_unpublish_failed } from "#lib/paraglide/messages/admin_post_unpublish_failed.js";
  import { admin_posts_archive } from "#lib/paraglide/messages/admin_posts_archive.js";
  import { admin_posts_delete_failed } from "#lib/paraglide/messages/admin_posts_delete_failed.js";
  import { admin_posts_delete_title } from "#lib/paraglide/messages/admin_posts_delete_title.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Dialog from "@hmziqrs/brand-svelte/ui/dialog";

  import { goto } from "$app/navigation";
  import type { PostForm } from "#src/routes/(admin)/_admin/post-form.svelte.ts";
  import TextField from "#src/routes/(admin)/_admin/text-field.svelte";

  let { form, status }: { form: PostForm; status: string } = $props();

  let showSchedule = $state(false);
  let scheduleDate = $state("");
  let showArchive = $state(false);
  let showDelete = $state(false);

  async function schedule() {
    if (scheduleDate && (await form.schedule(scheduleDate, admin_post_schedule_failed()))) showSchedule = false;
  }

  async function leaveAfter(action: () => Promise<boolean>) {
    if (!(await action())) return { message: form.error };
    await goto(localizeHref("/admin/blog"));
    return undefined;
  }
</script>

<div class="flex flex-wrap gap-3">
  <Button type="submit" disabled={form.saving}>
    {form.saving ? admin_common_saving() : admin_post_save_changes()}
  </Button>
  <Button variant="outline" href={localizeHref(`/admin/blog/${form.id}/preview`)} target="_blank" rel="noopener">
    {admin_post_preview()}
  </Button>
  {#if status === "draft" || status === "archived"}
    <Button variant="outline" disabled={form.saving} onclick={() => form.transition("publish", admin_post_publish_failed())}>
      {admin_post_publish()}
    </Button>
    <Button variant="outline" disabled={form.saving} onclick={() => (showSchedule = true)}>{admin_post_schedule()}</Button>
  {/if}
  {#if status === "scheduled"}
    <Button variant="outline" disabled={form.saving} onclick={() => form.cancelSchedule(admin_post_cancel_schedule_failed())}>
      {admin_post_cancel_schedule()}
    </Button>
  {/if}
  {#if status === "published"}
    <Button variant="outline" disabled={form.saving} onclick={() => form.transition("unpublish", admin_post_unpublish_failed())}>
      {admin_post_unpublish()}
    </Button>
  {/if}
  <Button variant="outline" onclick={() => (showArchive = true)}>{admin_posts_archive()}</Button>
  <Button variant="destructive" onclick={() => (showDelete = true)}>{admin_common_delete()}</Button>
</div>

<ConfirmAction
  bind:open={showArchive}
  tone="default"
  title={admin_post_archive_title()}
  description={admin_post_archive_body()}
  confirmLabel={admin_posts_archive()}
  onConfirm={() => leaveAfter(() => form.archive(admin_post_archive_failed()))}
/>
<ConfirmAction
  bind:open={showDelete}
  title={admin_posts_delete_title()}
  description={admin_post_delete_body()}
  confirmLabel={admin_common_delete()}
  onConfirm={() => leaveAfter(() => form.remove(admin_posts_delete_failed()))}
/>

<Dialog.Root bind:open={showSchedule}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{admin_post_schedule_title()}</Dialog.Title>
      <Dialog.Description>{admin_post_schedule_body()}</Dialog.Description>
    </Dialog.Header>
    <TextField
      id="schedule-date"
      label={admin_post_publish_at()}
      type="datetime-local"
      min={new Date().toISOString().slice(0, 16)}
      bind:value={scheduleDate}
    />
    <Dialog.Footer>
      <Button variant="outline" onclick={() => (showSchedule = false)}>{admin_common_cancel()}</Button>
      <Button disabled={form.saving || !scheduleDate} onclick={schedule}>{admin_post_schedule()}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
