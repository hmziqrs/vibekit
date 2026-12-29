<script lang="ts">
  import { common_generic_error } from "#lib/paraglide/messages/common_generic_error.js";
  import { settings_export_description } from "#lib/paraglide/messages/settings_export_description.js";
  import { settings_export_download } from "#lib/paraglide/messages/settings_export_download.js";
  import { settings_export_failed } from "#lib/paraglide/messages/settings_export_failed.js";
  import { settings_export_preparing } from "#lib/paraglide/messages/settings_export_preparing.js";
  import { settings_export_title } from "#lib/paraglide/messages/settings_export_title.js";
  import { settings_export_wait } from "#lib/paraglide/messages/settings_export_wait.js";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  let loading = $state(false);
  let error = $state("");

  async function exportData() {
    loading = true;
    error = "";
    try {
      const res = await fetch("/api/account/export");
      if (!res.ok) {
        error = res.status === 429 ? settings_export_wait() : settings_export_failed();
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="(.+)"/);
      a.download = match?.[1] ?? "vibekit-export.json";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      error = common_generic_error();
    } finally {
      loading = false;
    }
  }
</script>

<SettingsSection title={settings_export_title()} description={settings_export_description()}>
  <div class="p-4">
    <div class="flex flex-col gap-3">
      {#if error}
        <Notice tone="destructive" title={error} />
      {/if}
      <div>
        <Button variant="outline" onclick={exportData} disabled={loading}>
          {loading ? settings_export_preparing() : settings_export_download()}
        </Button>
      </div>
    </div>
  </div>
</SettingsSection>
