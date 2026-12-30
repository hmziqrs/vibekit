<script lang="ts">
  import PageTrail from "#lib/app/page-trail.svelte";
  import { common_danger_zone } from "#lib/paraglide/messages/common_danger_zone.js";
  import { common_description } from "#lib/paraglide/messages/common_description.js";
  import { common_general } from "#lib/paraglide/messages/common_general.js";
  import { common_invalid_input } from "#lib/paraglide/messages/common_invalid_input.js";
  import { common_name } from "#lib/paraglide/messages/common_name.js";
  import { common_save_changes } from "#lib/paraglide/messages/common_save_changes.js";
  import { common_saving } from "#lib/paraglide/messages/common_saving.js";
  import { nav_app_organizations } from "#lib/paraglide/messages/nav_app_organizations.js";
  import { nav_app_settings } from "#lib/paraglide/messages/nav_app_settings.js";
  import { orgs_load_one_failed } from "#lib/paraglide/messages/orgs_load_one_failed.js";
  import { teams_delete_description } from "#lib/paraglide/messages/teams_delete_description.js";
  import { teams_delete_failed } from "#lib/paraglide/messages/teams_delete_failed.js";
  import { teams_delete_title } from "#lib/paraglide/messages/teams_delete_title.js";
  import { teams_load_one_failed } from "#lib/paraglide/messages/teams_load_one_failed.js";
  import { teams_no_permission } from "#lib/paraglide/messages/teams_no_permission.js";
  import { teams_settings_title } from "#lib/paraglide/messages/teams_settings_title.js";
  import { teams_title } from "#lib/paraglide/messages/teams_title.js";
  import { teams_update_failed } from "#lib/paraglide/messages/teams_update_failed.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { Textarea } from "@hmziqrs/brand-svelte/ui/textarea";
  import FieldRow from "@hmziqrs/brand-svelte/blocks/app/settings/field-row.svelte";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { hasTeamPermission, type OrgRole, type TeamRole } from "#lib/permissions.ts";
  import { updateTeamSchema } from "#lib/domains/orgs/contract.ts";
  import { attempt, errorText, request } from "#src/routes/(app)/errors.ts";

  interface TeamDetail {
    team: { description: string | null; name: string };
    teamMembership: { role: TeamRole } | null;
  }

  let editName = $state("");
  let editDescription = $state("");
  let saving = $state(false);
  let saveError = $state("");
  let deleteOpen = $state(false);
  let loaded = $state(false);
  const queryClient = useQueryClient();

  const orgId = page.params["id"];
  const teamId = page.params["teamId"];
  const teamUrl = `/api/orgs/${orgId}/teams/${teamId}`;

  const orgQuery = createQuery(() => ({
    queryFn: () =>
      request<{ membership: { role: OrgRole }; organization: { name: string } }>(
        `/api/orgs/${orgId}`,
        orgs_load_one_failed(),
      ),
    queryKey: ["organization", orgId],
  }));

  const teamQuery = createQuery(() => ({
    queryFn: () => request<TeamDetail>(teamUrl, teams_load_one_failed()),
    queryKey: ["team", orgId, teamId],
  }));

  function can(permission: Parameters<typeof hasTeamPermission>[2]) {
    const orgRole = orgQuery.data?.membership.role;
    if (!orgRole || !teamQuery.data) return false;
    return hasTeamPermission(orgRole, teamQuery.data.teamMembership?.role ?? null, permission);
  }

  const canUpdate = $derived(can("team.update"));
  const canDelete = $derived(can("team.delete"));

  $effect(() => {
    if (teamQuery.data && !loaded) {
      editName = teamQuery.data.team.name;
      editDescription = teamQuery.data.team.description ?? "";
      loaded = true;
    }
  });

  async function saveTeam(event: SubmitEvent) {
    event.preventDefault();
    saveError = "";
    const parsed = updateTeamSchema.safeParse({ description: editDescription || null, name: editName });
    if (!parsed.success) {
      saveError = parsed.error.issues[0]?.message ?? common_invalid_input();
      return;
    }
    saving = true;
    try {
      await request(teamUrl, teams_update_failed(), "PATCH", parsed.data);
      await queryClient.invalidateQueries({ queryKey: ["team", orgId, teamId] });
    } catch (error) {
      saveError = errorText(error, teams_update_failed());
    } finally {
      saving = false;
    }
  }

  function deleteTeam() {
    return attempt(async () => {
      await request(teamUrl, teams_delete_failed(), "DELETE");
      await goto(localizeHref(`/app/organizations/${orgId}/teams`));
    }, teams_delete_failed());
  }
</script>

<ConfirmAction
  bind:open={deleteOpen}
  title={teams_delete_title()}
  description={teams_delete_description()}
  confirmLabel={teams_delete_title()}
  onConfirm={deleteTeam}
/>

<AppPage width="narrow">
  <div class="flex flex-col gap-6">
    <AppPageHeader
      title={teams_settings_title()} 
    />
    <PageTrail crumbs={[
        { label: nav_app_organizations(), href: localizeHref("/app/organizations") },
        { label: orgQuery.data?.organization.name ?? "…", href: localizeHref(`/app/organizations/${orgId}`) },
        { label: teams_title(), href: localizeHref(`/app/organizations/${orgId}/teams`) },
        { label: teamQuery.data?.team.name ?? "…", href: localizeHref(`/app/organizations/${orgId}/teams/${teamId}`) },
        { label: nav_app_settings() },
      ]} />
    {#if teamQuery.isPending}
      <Skeleton shape="details" />
    {:else if teamQuery.isError}
      <ErrorState size="compact" title={teams_load_one_failed()} retry onRetry={() => void teamQuery.refetch()} />
    {:else if teamQuery.data}
      {#if canUpdate}
        <SettingsSection title={common_general()}>
          <div class="p-4">
            <form onsubmit={saveTeam} class="flex flex-col gap-4">
              {#if saveError}
                <Notice tone="destructive" title={saveError} />
              {/if}
              <FieldRow for="team-name" label={common_name()}>
                {#snippet control()}
                  <Input id="team-name" bind:value={editName} disabled={saving} required />
                {/snippet}
              </FieldRow>
              <FieldRow for="team-desc" label={common_description()}>
                {#snippet control()}
                  <Textarea id="team-desc" bind:value={editDescription} rows={3} disabled={saving} />
                {/snippet}
              </FieldRow>
              <div>
                <Button type="submit" disabled={saving || !editName.trim()}>
                  {saving ? common_saving() : common_save_changes()}
                </Button>
              </div>
            </form>
          </div>
        </SettingsSection>
      {:else}
        <Notice tone="info" title={teams_no_permission()} />
      {/if}
      {#if canDelete}
        <SettingsSection title={common_danger_zone()} description={teams_delete_description()} tone="destructive">
          <div class="p-4">
            <div><Button variant="destructive" onclick={() => (deleteOpen = true)}>{teams_delete_title()}</Button></div>
          </div>
        </SettingsSection>
      {/if}
    {/if}
  </div>
</AppPage>
