<script lang="ts">
  import PageTrail from "#lib/app/page-trail.svelte";
  import { activity_member_add } from "#lib/paraglide/messages/activity_member_add.js";
  import { activity_member_remove } from "#lib/paraglide/messages/activity_member_remove.js";
  import { activity_member_role } from "#lib/paraglide/messages/activity_member_role.js";
  import { activity_team_create } from "#lib/paraglide/messages/activity_team_create.js";
  import { activity_team_delete } from "#lib/paraglide/messages/activity_team_delete.js";
  import { activity_team_update } from "#lib/paraglide/messages/activity_team_update.js";
  import { common_actions } from "#lib/paraglide/messages/common_actions.js";
  import { common_add } from "#lib/paraglide/messages/common_add.js";
  import { common_adding } from "#lib/paraglide/messages/common_adding.js";
  import { common_cancel } from "#lib/paraglide/messages/common_cancel.js";
  import { common_invalid_input } from "#lib/paraglide/messages/common_invalid_input.js";
  import { common_name } from "#lib/paraglide/messages/common_name.js";
  import { common_remove } from "#lib/paraglide/messages/common_remove.js";
  import { common_role } from "#lib/paraglide/messages/common_role.js";
  import { dashboard_activity_failed } from "#lib/paraglide/messages/dashboard_activity_failed.js";
  import { dashboard_no_activity } from "#lib/paraglide/messages/dashboard_no_activity.js";
  import { dashboard_recent_activity } from "#lib/paraglide/messages/dashboard_recent_activity.js";
  import { members_add } from "#lib/paraglide/messages/members_add.js";
  import { members_add_failed } from "#lib/paraglide/messages/members_add_failed.js";
  import { members_change_role } from "#lib/paraglide/messages/members_change_role.js";
  import { members_load_failed } from "#lib/paraglide/messages/members_load_failed.js";
  import { members_remove_failed } from "#lib/paraglide/messages/members_remove_failed.js";
  import { members_remove_team_description } from "#lib/paraglide/messages/members_remove_team_description.js";
  import { members_remove_title } from "#lib/paraglide/messages/members_remove_title.js";
  import { members_role_failed } from "#lib/paraglide/messages/members_role_failed.js";
  import { members_select_placeholder } from "#lib/paraglide/messages/members_select_placeholder.js";
  import { members_title } from "#lib/paraglide/messages/members_title.js";
  import { nav_app_organizations } from "#lib/paraglide/messages/nav_app_organizations.js";
  import { nav_app_settings } from "#lib/paraglide/messages/nav_app_settings.js";
  import { orgs_load_one_failed } from "#lib/paraglide/messages/orgs_load_one_failed.js";
  import { role_user } from "#lib/paraglide/messages/role_user.js";
  import { teams_load_one_failed } from "#lib/paraglide/messages/teams_load_one_failed.js";
  import { teams_title } from "#lib/paraglide/messages/teams_title.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import * as Table from "@hmziqrs/brand-svelte/ui/table";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import FieldRow from "@hmziqrs/brand-svelte/blocks/app/settings/field-row.svelte";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import AppTableFrame from "@hmziqrs/brand-svelte/blocks/app/table/app-table-frame.svelte";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

  import { page } from "$app/state";
  import { formatTimeAgo } from "#lib/notification-utils.ts";
  import { hasTeamPermission, type OrgRole, type TeamRole } from "#lib/permissions.ts";
  import { addTeamMemberSchema } from "#lib/domains/orgs/contract.ts";
  import { attempt, errorText, request } from "#src/routes/(app)/errors.ts";
  import FieldSelect from "#src/routes/(app)/field-select.svelte";
  import { roleLabel } from "#src/routes/(app)/labels.ts";

  interface TeamDetail {
    team: { description: string | null; name: string };
    teamMembership: { role: TeamRole } | null;
  }

  interface TeamMemberRow {
    email: string;
    id: string;
    name: string;
    role: TeamRole;
    userId: string;
  }

  interface OrgMemberRow {
    email: string;
    name: string;
    userId: string;
  }

  interface ActivityEntry {
    action: string;
    actorName: string;
    createdAt: string;
    entityType: string | null;
    id: string;
  }

  let showAddMember = $state(false);
  let selectedUserId = $state("");
  let selectedRole = $state("member");
  let adding = $state(false);
  let error = $state("");
  let mutationError = $state("");
  let removeOpen = $state(false);
  let removeTarget = $state<TeamMemberRow | null>(null);
  const queryClient = useQueryClient();

  const orgId = page.params["id"];
  const teamId = page.params["teamId"];
  const teamUrl = `/api/orgs/${orgId}/teams/${teamId}`;

  const teamQuery = createQuery(() => ({
    queryFn: () => request<TeamDetail>(teamUrl, teams_load_one_failed()),
    queryKey: ["team", orgId, teamId],
  }));

  const membersQuery = createQuery(() => ({
    queryFn: async () =>
      (await request<{ members: TeamMemberRow[] }>(`${teamUrl}/members`, members_load_failed())).members,
    queryKey: ["team-members", orgId, teamId],
  }));

  const orgMembersQuery = createQuery(() => ({
    queryFn: async () =>
      (await request<{ members: OrgMemberRow[] }>(`/api/orgs/${orgId}/members`, members_load_failed())).members,
    queryKey: ["org-members", orgId],
  }));

  const activityQuery = createQuery(() => ({
    queryFn: async () =>
      (await request<{ activities: ActivityEntry[] }>(`${teamUrl}/activity`, dashboard_activity_failed())).activities,
    queryKey: ["team-activity", orgId, teamId],
  }));

  const orgQuery = createQuery(() => ({
    queryFn: () =>
      request<{ membership: { role: OrgRole }; organization: { name: string } }>(
        `/api/orgs/${orgId}`,
        orgs_load_one_failed(),
      ),
    queryKey: ["organization", orgId],
  }));

  function can(permission: Parameters<typeof hasTeamPermission>[2]) {
    const orgRole = orgQuery.data?.membership.role;
    if (!orgRole || !teamQuery.data) return false;
    return hasTeamPermission(orgRole, teamQuery.data.teamMembership?.role ?? null, permission);
  }

  const canAddMembers = $derived(can("team.members.add"));
  const canManageMembers = $derived(can("team.members.manage"));
  const canUpdateTeam = $derived(can("team.settings.read"));

  const availableOptions = $derived([
    { value: "", label: members_select_placeholder() },
    ...(orgMembersQuery.data ?? [])
      .filter((om) => !(membersQuery.data ?? []).some((tm) => tm.userId === om.userId))
      .map((om) => ({ value: om.userId, label: `${om.name} (${om.email})` })),
  ]);
  const addRoles = $derived(["member", "lead"].map((value) => ({ value, label: roleLabel(value) })));
  const teamRoles = $derived(["lead", "member"].map((value) => ({ value, label: roleLabel(value) })));

  async function addMember(event: SubmitEvent) {
    event.preventDefault();
    error = "";
    const parsed = addTeamMemberSchema.safeParse({ role: selectedRole, userId: selectedUserId });
    if (!parsed.success) {
      error = parsed.error.issues[0]?.message ?? common_invalid_input();
      return;
    }
    adding = true;
    try {
      await request(`${teamUrl}/members`, members_add_failed(), "POST", parsed.data);
      await queryClient.invalidateQueries({ queryKey: ["team-members", orgId, teamId] });
      selectedUserId = "";
      selectedRole = "member";
      showAddMember = false;
    } catch (caught) {
      error = errorText(caught, members_add_failed());
    } finally {
      adding = false;
    }
  }

  function removeMember() {
    return attempt(async () => {
      await request(`${teamUrl}/members/${removeTarget?.id}`, members_remove_failed(), "DELETE");
      await queryClient.invalidateQueries({ queryKey: ["team-members", orgId, teamId] });
    }, members_remove_failed());
  }

  async function changeRole(memberId: string, newRole: string) {
    mutationError = "";
    try {
      await request(`${teamUrl}/members/${memberId}`, members_role_failed(), "PATCH", { role: newRole });
      await queryClient.invalidateQueries({ queryKey: ["team-members", orgId, teamId] });
    } catch (caught) {
      mutationError = errorText(caught, members_role_failed());
    }
  }

  function actionLabel(action: string): string {
    const labels: Record<string, () => string> = {
      "team.create": () => activity_team_create(),
      "team.delete": () => activity_team_delete(),
      "team.member.add": () => activity_member_add(),
      "team.member.remove": () => activity_member_remove(),
      "team.member.update_role": () => activity_member_role(),
      "team.update": () => activity_team_update(),
    };
    return labels[action]?.() ?? action;
  }
</script>

<ConfirmAction
  bind:open={removeOpen}
  title={members_remove_title()}
  description={members_remove_team_description({ name: removeTarget?.name ?? "" })}
  confirmLabel={common_remove()}
  onConfirm={removeMember}
/>

<AppPage>
  {#if teamQuery.isPending}
    <Skeleton shape="details" />
  {:else if teamQuery.isError}
    <ErrorState size="compact" title={teams_load_one_failed()} retry onRetry={() => void teamQuery.refetch()} />
  {:else if teamQuery.data}
    {const detail = $derived(teamQuery.data)}
    <div class="flex flex-col gap-6">
      {#snippet actions()}
        {#if canAddMembers}
          <Button onclick={() => (showAddMember = !showAddMember)}>
            {showAddMember ? common_cancel() : members_add()}
          </Button>
        {/if}
        {#if canUpdateTeam}
          <Button href={localizeHref(`/app/organizations/${orgId}/teams/${teamId}/settings`)} variant="outline">{nav_app_settings()}</Button>
        {/if}
      {/snippet}
      <AppPageHeader
        title={detail.team.name}
        description={detail.team.description || undefined} 
        {actions}
      />
      <PageTrail crumbs={[
          { label: nav_app_organizations(), href: localizeHref("/app/organizations") },
          { label: orgQuery.data?.organization.name ?? "…", href: localizeHref(`/app/organizations/${orgId}`) },
          { label: teams_title(), href: localizeHref(`/app/organizations/${orgId}/teams`) },
          { label: detail.team.name },
        ]} />

      {#if showAddMember}
        <SettingsSection title={members_add()}>
          <div class="p-4">
            <form onsubmit={addMember} class="flex flex-col gap-4">
              {#if error}
                <Notice tone="destructive" title={error} />
              {/if}
              <FieldRow for="add-member" label={role_user()}>
                {#snippet control()}
                  <FieldSelect id="add-member" bind:value={selectedUserId} options={availableOptions} />
                {/snippet}
              </FieldRow>
              <FieldRow for="add-role" label={common_role()}>
                {#snippet control()}
                  <FieldSelect id="add-role" bind:value={selectedRole} options={addRoles} />
                {/snippet}
              </FieldRow>
              <div>
                <Button type="submit" disabled={adding || !selectedUserId}>{adding ? common_adding() : common_add()}</Button>
              </div>
            </form>
          </div>
        </SettingsSection>
      {/if}

      <h2 class="text-lg font-medium">{members_title()}</h2>
      {#if mutationError}
        <Notice tone="destructive" title={mutationError} />
      {/if}
      {#if membersQuery.isPending}
        <Skeleton shape="table" rows={3} />
      {:else if membersQuery.error}
        <ErrorState size="compact" title={members_load_failed()} retry onRetry={() => void membersQuery.refetch()} />
      {:else if membersQuery.data}
        <AppTableFrame>
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>{common_name()}</Table.Head>
                <Table.Head>{common_role()}</Table.Head>
                <Table.Head class="text-end">{common_actions()}</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each membersQuery.data as member (member.id)}
                <Table.Row>
                  <Table.Cell>
                    <span class="block font-medium"><bdi>{member.name}</bdi></span>
                    <span class="block text-sm text-muted-foreground"><bdi>{member.email}</bdi></span>
                  </Table.Cell>
                  <Table.Cell>
                    {#if canManageMembers}
                      <FieldSelect
                        aria-label={members_change_role()}
                        value={member.role}
                        options={teamRoles}
                        onchange={(event) => changeRole(member.id, event.currentTarget.value)}
                      />
                    {:else}
                      <Tag>{roleLabel(member.role)}</Tag>
                    {/if}
                  </Table.Cell>
                  <Table.Cell class="text-end">
                    {#if canManageMembers}
                      <Button
                        variant="ghost"
                        size="sm"
                        onclick={() => {
                          removeTarget = member;
                          removeOpen = true;
                        }}
                      >
                        {common_remove()}
                      </Button>
                    {/if}
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        </AppTableFrame>
      {/if}

      <h2 class="text-lg font-medium">{dashboard_recent_activity()}</h2>
      {#if activityQuery.isPending}
        <Skeleton shape="details" rows={3} />
      {:else if activityQuery.error}
        <ErrorState size="compact" title={dashboard_activity_failed()} retry onRetry={() => void activityQuery.refetch()} />
      {:else if activityQuery.data && activityQuery.data.length > 0}
        <ul class="flex flex-col divide-y divide-border rounded-card border border-border">
          {#each activityQuery.data as entry (entry.id)}
            <li class="flex items-center justify-between gap-3 p-4">
              <span class="text-sm">
                <span class="font-medium"><bdi>{entry.actorName}</bdi></span>
                <span class="text-muted-foreground">{actionLabel(entry.action)}</span>
                {#if entry.entityType}
                  <span class="block text-xs text-muted-foreground">{entry.entityType}</span>
                {/if}
              </span>
              <span class="text-xs text-muted-foreground">{formatTimeAgo(entry.createdAt)}</span>
            </li>
          {/each}
        </ul>
      {:else}
        <EmptyState size="inline" title={dashboard_no_activity()} />
      {/if}
    </div>
  {/if}
</AppPage>
