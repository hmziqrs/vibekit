<script lang="ts">
  import { admin_settings_announcements_tab } from "#lib/paraglide/messages/admin_settings_announcements_tab.js";
  import { admin_settings_config_failed } from "#lib/paraglide/messages/admin_settings_config_failed.js";
  import { admin_settings_flags_tab } from "#lib/paraglide/messages/admin_settings_flags_tab.js";
  import { admin_settings_history_tab } from "#lib/paraglide/messages/admin_settings_history_tab.js";
  import { admin_settings_maintenance_tab } from "#lib/paraglide/messages/admin_settings_maintenance_tab.js";
  import { admin_settings_save_failed } from "#lib/paraglide/messages/admin_settings_save_failed.js";
  import { admin_settings_sections_label } from "#lib/paraglide/messages/admin_settings_sections_label.js";
  import { admin_settings_subtitle } from "#lib/paraglide/messages/admin_settings_subtitle.js";
  import { admin_settings_title } from "#lib/paraglide/messages/admin_settings_title.js";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import TabStrip from "@hmziqrs/brand-svelte/components/tab-strip.svelte";
  import { createQuery } from "@tanstack/svelte-query";

  import { attempt, getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import Announcements from "#src/routes/(admin)/_admin/settings-announcements.svelte";
  import Config from "#src/routes/(admin)/_admin/settings-config.svelte";
  import History from "#src/routes/(admin)/_admin/settings-history.svelte";
  import Maintenance from "#src/routes/(admin)/_admin/settings-maintenance.svelte";
  import { param, setQuery } from "#src/routes/(admin)/_admin/query.ts";

  interface ConfigEntry {
    description: string;
    key: string;
    type: "boolean" | "json" | "string";
    value: string;
  }

  let saving = $state(false);
  let mutationError = $state("");
  const section = $derived(param("section", "config"));

  const configQuery = createQuery(() => ({
    queryFn: () => getJson<ConfigEntry[]>("/api/admin/config", admin_settings_config_failed()),
    queryKey: ["admin", "config"],
    retry: 1,
  }));

  async function save(key: string, value: string): Promise<boolean> {
    saving = true;
    mutationError = await attempt(async () => {
      await send(`/api/admin/config/${key}`, "PATCH", admin_settings_save_failed(), { value });
      await configQuery.refetch();
    });
    saving = false;
    return mutationError === "";
  }

  const sections = $derived([
    { value: "config", label: admin_settings_flags_tab() },
    { value: "maintenance", label: admin_settings_maintenance_tab() },
    { value: "history", label: admin_settings_history_tab() },
    { value: "announcements", label: admin_settings_announcements_tab() },
  ]);
</script>

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_settings_title()} description={admin_settings_subtitle()} />
    <TabStrip
      driver="pressed"
      label={admin_settings_sections_label()}
      items={sections}
      value={section}
      onvaluechange={(value: string) => setQuery({ section: value === "config" ? "" : value })}
    />
    {#if mutationError}
      <Notice tone="destructive" title={mutationError} />
    {/if}
    {#if section === "maintenance"}
      <Maintenance
        entries={configQuery.data ?? []}
        pending={configQuery.isPending}
        {saving}
        {save}
      />
    {:else if section === "history"}
      <History />
    {:else if section === "announcements"}
      <Announcements />
    {:else}
      <Config
        entries={(configQuery.data ?? []).filter((c) => c.key !== "maintenance_mode" && c.key !== "maintenance_message")}
        status={configQuery.status}
        onRetry={() => void configQuery.refetch()}
        {saving}
        {save}
      />
    {/if}
  </div>
</AppPage>
