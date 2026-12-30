<script lang="ts">
  import FileDrop from "@hmziqrs/brand-svelte/components/file-drop.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { refusalText } from "#lib/refusal-text.ts";

  import { upload_cover_alt } from "#lib/paraglide/messages/upload_cover_alt.js";
  import { upload_cover_label } from "#lib/paraglide/messages/upload_cover_label.js";
  import { upload_drop_label } from "#lib/paraglide/messages/upload_drop_label.js";
  import { upload_failed } from "#lib/paraglide/messages/upload_failed.js";
  import { upload_hint } from "#lib/paraglide/messages/upload_hint.js";
  import { upload_invalid_type } from "#lib/paraglide/messages/upload_invalid_type.js";
  import { upload_network_error } from "#lib/paraglide/messages/upload_network_error.js";
  import { upload_remove } from "#lib/paraglide/messages/upload_remove.js";
  import { upload_too_large } from "#lib/paraglide/messages/upload_too_large.js";
  import { upload_uploading } from "#lib/paraglide/messages/upload_uploading.js";

  const {
    currentUrl = "",
    onUpload,
    onRemove,
  }: {
    currentUrl?: string;
    onUpload: (url: string) => void;
    onRemove: () => void;
  } = $props();

  let uploading = $state(false);
  let errorMessage = $state("");

  const MAX_SIZE = 5 * 1024 * 1024;
  const ACCEPT = "image/jpeg,image/png,image/webp,image/gif";

  async function send(file: File) {
    const body = new FormData();
    body.append("file", file);
    const res = await fetch("/api/admin/upload", { body, method: "POST" });
    const data = (await res.json()) as { url?: string; error?: { message?: string } };
    if (!res.ok || !data.url) {
      errorMessage = refusalText({ message: data.error?.message, status: res.status }, upload_failed());
      return;
    }
    onUpload(data.url);
  }

  async function handleFiles(files: File[]) {
    const [file] = files;
    if (!file || uploading) return;
    if (!file.type.startsWith("image/")) {
      errorMessage = upload_invalid_type();
      return;
    }
    if (file.size > MAX_SIZE) {
      errorMessage = upload_too_large({ size: (file.size / 1024 / 1024).toFixed(1) });
      return;
    }
    errorMessage = "";
    uploading = true;
    try {
      await send(file);
    } catch {
      errorMessage = upload_network_error();
    } finally {
      uploading = false;
    }
  }
</script>

<div class="flex flex-col gap-2">
  <p class="text-sm font-medium">{upload_cover_label()}</p>

  {#if errorMessage}
    <Notice tone="destructive" title={errorMessage} />
  {/if}

  {#if currentUrl}
    <div class="flex flex-col items-start gap-2">
      <img loading="lazy" src={currentUrl} alt={upload_cover_alt()} class="h-48 w-full rounded-card border object-cover" />
      <Button variant="outline" size="sm" onclick={onRemove}>{upload_remove()}</Button>
    </div>
  {:else}
    <FileDrop label={upload_drop_label()} accept={ACCEPT} hint={upload_hint()} multiple={false} onfiles={handleFiles} />
    {#if uploading}
      <p class="text-sm text-muted-foreground" role="status">{upload_uploading()}</p>
    {/if}
  {/if}
</div>
