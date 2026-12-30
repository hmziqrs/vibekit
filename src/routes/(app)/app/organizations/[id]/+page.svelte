<script lang="ts">
  import PageTrail from "#lib/app/page-trail.svelte";
  import { common_actions } from "#lib/paraglide/messages/common_actions.js";
  import { common_email } from "#lib/paraglide/messages/common_email.js";
  import { common_invalid_input } from "#lib/paraglide/messages/common_invalid_input.js";
  import { common_joined } from "#lib/paraglide/messages/common_joined.js";
  import { common_name } from "#lib/paraglide/messages/common_name.js";
  import { common_remove } from "#lib/paraglide/messages/common_remove.js";
  import { common_revoke } from "#lib/paraglide/messages/common_revoke.js";
  import { common_revoking } from "#lib/paraglide/messages/common_revoking.js";
  import { common_role } from "#lib/paraglide/messages/common_role.js";
  import { common_sending } from "#lib/paraglide/messages/common_sending.js";
  import { invitations_load_failed } from "#lib/paraglide/messages/invitations_load_failed.js";
  import { members_change_role } from "#lib/paraglide/messages/members_change_role.js";
  import { members_email_placeholder } from "#lib/paraglide/messages/members_email_placeholder.js";
  import { members_invite } from "#lib/paraglide/messages/members_invite.js";
  import { members_invite_failed } from "#lib/paraglide/messages/members_invite_failed.js";
  import { members_invite_heading } from "#lib/paraglide/messages/members_invite_heading.js";
  import { members_invite_sent } from "#lib/paraglide/messages/members_invite_sent.js";
  import { members_invited } from "#lib/paraglide/messages/members_invited.js";
  import { members_load_failed } from "#lib/paraglide/messages/members_load_failed.js";
  import { members_pending_title } from "#lib/paraglide/messages/members_pending_title.js";
  import { members_remove_description } from "#lib/paraglide/messages/members_remove_description.js";
  import { members_remove_failed } from "#lib/paraglide/messages/members_remove_failed.js";
  import { members_remove_title } from "#lib/paraglide/messages/members_remove_title.js";
  import { members_revoke_failed } from "#lib/paraglide/messages/members_revoke_failed.js";
  import { members_role_failed } from "#lib/paraglide/messages/members_role_failed.js";
  import { members_title } from "#lib/paraglide/messages/members_title.js";
  import { nav_app_organizations } from "#lib/paraglide/messages/nav_app_organizations.js";
  import { nav_app_settings } from "#lib/paraglide/messages/nav_app_settings.js";
  import { orgs_created_on } from "#lib/paraglide/messages/orgs_created_on.js";
  import { orgs_leave } from "#lib/paraglide/messages/orgs_leave.js";
  import { orgs_leave_description } from "#lib/paraglide/messages/orgs_leave_description.js";
  import { orgs_leave_failed } from "#lib/paraglide/messages/orgs_leave_failed.js";
  import { orgs_leave_title } from "#lib/paraglide/messages/orgs_leave_title.js";
  import { orgs_load_one_failed } from "#lib/paraglide/messages/orgs_load_one_failed.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import * as Table from "@hmziqrs/brand-svelte/ui/table";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import FieldRow from "@hmziqrs/brand-svelte/blocks/app/settings/field-row.svelte";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import AppTableFrame from "@hmziqrs/brand-svelte/blocks/app/table/app-table-frame.svelte";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { formatDate } from "#lib/i18n.svelte.ts";
  import { hasPermission, type OrgRole } from "#lib/permissions.ts";
  import { inviteMemberSchema } from "#lib/validators/organization.ts";
  import { attempt, errorText, request } from "#src/routes/(app)/errors.ts";
  import FieldSelect from "#src/routes/(app)/field-select.svelte";
  import { roleLabel } from "#src/routes/(app)/labels.ts";

  interface OrgDetail {
    membership: { role: string };
    organization: { createdAt: string; description: string | null; id: string; name: string; slug: string };
  }

  interface OrgMember {
    email: string;
    id: string;
    joinedAt: string;
    name: string;
    role: string;
  }

  interface Invitation {
    createdAt: string;
    email: string;
    id: string;
    role: string;
  }

  let inviteEmail = $state("");
  let inviteRole = $state("member");
  let inviting = $state(false);
  let inviteError = $state("");
  let inviteSuccess = $state("");
  let changingRoleId = $state("");
  let revokingId = $state("");
  let mutationError = $state("");
  let leaveOpen = $state(false);
  let removeOpen = $state(false);
  let removeTarget = $state<OrgMember | null>(null);

  const orgId = $derived(page.params["id"]);
  const queryClient = useQueryClient();

  const orgQuery = createQuery(() => ({
    queryFn: () => request<OrgDetail>(`/api/orgs/${orgId}`, orgs_load_one_failed()),
    queryKey: ["organization", orgId],
  }));

  const membersQuery = createQuery(() => ({
    enabled: Boolean(orgQuery.data),
    queryFn: async () =>
      (await request<{ members: OrgMember[] }>(`/api/orgs/${orgId}/members`, members_load_failed())).members,
    queryKey: ["organization-members", orgId],
  }));

  const role = $derived(orgQuery.data?.membership.role as OrgRole | undefined);
  const canInvite = $derived(role ? hasPermission(role, "org.members.invite") : false);
  const canManageMembers = $derived(role ? hasPermission(role, "org.members.manage") : false);

  const invitationsQuery = createQuery(() => ({
    enabled: canInvite,
    queryFn: async () =>
      (await request<{ invitations: Invitation[] }>(`/api/orgs/${orgId}/invitations`, invitations_load_failed()))
        .invitations,
    queryKey: ["organization-invitations", orgId],
  }));

  const inviteRoles = $derived(["member", "admin", "viewer"].map((value) => ({ value, label: roleLabel(value) })));
  const memberRoles = $derived(["admin", "member", "viewer"].map((value) => ({ value, label: roleLabel(value) })));

  async function revokeInvitation(invitationId: string) {
    revokingId = invitationId;
    try {
      await request(`/api/orgs/${orgId}/invitations/${invitationId}`, members_revoke_failed(), "DELETE");
      await queryClient.invalidateQueries({ queryKey: ["organization-invitations", orgId] });
    } catch (error) {
      mutationError = errorText(error, members_revoke_failed());
    } finally {
      revokingId = "";
    }
  }

  async function inviteMember(event: SubmitEvent) {
    event.preventDefault();
    inviteError = "";
    inviteSuccess = "";
    const parsed = inviteMemberSchema.safeParse({ email: inviteEmail, role: inviteRole });
    if (!parsed.success) {
      inviteError = parsed.error.issues[0]?.message ?? common_invalid_input();
      return;
    }
    inviting = true;
    try {
      await request(`/api/orgs/${orgId}/members/invite`, members_invite_failed(), "POST", parsed.data);
      inviteSuccess = members_invite_sent({ email: inviteEmail });
      inviteEmail = "";
      inviteRole = "member";
      await queryClient.invalidateQueries({ queryKey: ["organization-invitations", orgId] });
    } catch (error) {
      inviteError = errorText(error, members_invite_failed());
    } finally {
      inviting = false;
    }
  }

  function removeMember() {
    return attempt(async () => {
      await request(`/api/orgs/${orgId}/members/${removeTarget?.id}`, members_remove_failed(), "DELETE");
      await queryClient.invalidateQueries({ queryKey: ["organization-members", orgId] });
    }, members_remove_failed());
  }

  async function changeRole(memberId: string, newRole: string) {
    if (changingRoleId) return;
    changingRoleId = memberId;
    mutationError = "";
    try {
      await request(`/api/orgs/${orgId}/members/${memberId}`, members_role_failed(), "PATCH", { role: newRole });
      await queryClient.invalidateQueries({ queryKey: ["organization-members", orgId] });
    } catch (error) {
      mutationError = errorText(error, members_role_failed());
    } finally {
      changingRoleId = "";
    }
  }

  function leaveOrganization() {
    return attempt(async () => {
      await request(`/api/orgs/${orgId}/leave`, orgs_leave_failed(), "POST");
      await queryClient.invalidateQueries({ queryKey: ["organization", orgId] });
      await goto(localizeHref("/app/organizations"));
    }, orgs_leave_failed());
  }
</script>

<AppPage>
  {#if orgQuery.isPending}
    <Skeleton shape="details" />
  {:else if orgQuery.isError}
    <ErrorState size="compact" title={orgs_load_one_failed()} retry onRetry={() => void orgQuery.refetch()} />
  {:else if orgQuery.data}
    {const org = $derived(orgQuery.data.organization)}
    {const membership = $derived(orgQuery.data.membership)}
    <ConfirmAction
      bind:open={leaveOpen}
      title={orgs_leave_title()}
      description={orgs_leave_description({ name: org.name })}
      confirmLabel={orgs_leave_title()}
      onConfirm={leaveOrganization}
    />
    <ConfirmAction
      bind:open={removeOpen}
      title={members_remove_title()}
      description={members_remove_description({ name: removeTarget?.name ?? "" })}
      confirmLabel={common_remove()}
      onConfirm={removeMember}
    />

    <div class="flex flex-col gap-6">
      {#snippet actions()}
        <Tag>{roleLabel(membership.role)}</Tag>
        {#if hasPermission(membership.role as OrgRole, "org.settings.read")}
          <Button href={localizeHref(`/app/organizations/${org.id}/settings`)} variant="outline">{nav_app_settings()}</Button>
        {/if}
        {#if membership.role !== "owner"}
          <Button variant="destructive" onclick={() => (leaveOpen = true)}>{orgs_leave()}</Button>
        {/if}
      {/snippet}
      <AppPageHeader
        title={org.name}
        description={org.description || undefined} 
        {actions}
      />
      <PageTrail crumbs={[{ label: nav_app_organizations(), href: localizeHref("/app/organizations") }, { label: org.name }]} />
      <p class="text-sm text-muted-foreground">
        <bdi dir="ltr">/{org.slug}</bdi> · {orgs_created_on({ date: formatDate(org.createdAt) })}
      </p>

      {#if mutationError}
        <Notice tone="destructive" title={mutationError} />
      {/if}

      {#if canInvite}
        <SettingsSection title={members_invite_heading()}>
          <div class="p-4">
            <form onsubmit={inviteMember} class="flex flex-col gap-4">
              <FieldRow for="invite-email" label={common_email()}>
                {#snippet control()}
                  <Input id="invite-email" type="email" bind:value={inviteEmail} placeholder={members_email_placeholder()} required />
                {/snippet}
              </FieldRow>
              <FieldRow for="invite-role" label={common_role()}>
                {#snippet control()}
                  <FieldSelect id="invite-role" bind:value={inviteRole} options={inviteRoles} />
                {/snippet}
              </FieldRow>
              <div>
                <Button type="submit" disabled={inviting || !inviteEmail.trim()}>
                  {inviting ? common_sending() : members_invite()}
                </Button>
              </div>
              {#if inviteError}
                <Notice tone="destructive" title={inviteError} />
              {/if}
              {#if inviteSuccess}
                <Notice tone="success" title={inviteSuccess} />
              {/if}
            </form>
          </div>
        </SettingsSection>
      {/if}

      <h2 class="text-lg font-medium">{members_title()}</h2>
      {#if membersQuery.isPending}
        <Skeleton shape="table" rows={3} />
      {:else if membersQuery.error}
        <ErrorState size="compact" title={members_load_failed()} retry onRetry={() => void membersQuery.refetch()} />
      {:else}
        <AppTableFrame>
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>{common_name()}</Table.Head>
                <Table.Head>{common_role()}</Table.Head>
                <Table.Head>{common_joined()}</Table.Head>
                <Table.Head class="text-end">{common_actions()}</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each membersQuery.data ?? [] as member (member.id)}
                {const manageable = $derived(member.role !== "owner" && canManageMembers)}
                <Table.Row>
                  <Table.Cell>
                    <span class="block font-medium"><bdi>{member.name}</bdi></span>
                    <span class="block text-sm text-muted-foreground"><bdi>{member.email}</bdi></span>
                  </Table.Cell>
                  <Table.Cell>
                    {#if manageable}
                      <FieldSelect
                        aria-label={members_change_role()}
                        value={member.role}
                        disabled={changingRoleId === member.id}
                        options={memberRoles}
                        onchange={(event) => changeRole(member.id, event.currentTarget.value)}
                      />
                    {:else}
                      <Tag>{roleLabel(member.role)}</Tag>
                    {/if}
                  </Table.Cell>
                  <Table.Cell>{formatDate(member.joinedAt)}</Table.Cell>
                  <Table.Cell class="text-end">
                    {#if manageable}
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

      {#if canInvite && invitationsQuery.data && invitationsQuery.data.length > 0}
        <h2 class="text-lg font-medium">{members_pending_title()}</h2>
        <AppTableFrame>
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>{common_email()}</Table.Head>
                <Table.Head>{common_role()}</Table.Head>
                <Table.Head>{members_invited()}</Table.Head>
                <Table.Head class="text-end">{common_actions()}</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each invitationsQuery.data as invitation (invitation.id)}
                <Table.Row>
                  <Table.Cell><bdi>{invitation.email}</bdi></Table.Cell>
                  <Table.Cell>{roleLabel(invitation.role)}</Table.Cell>
                  <Table.Cell>{formatDate(invitation.createdAt)}</Table.Cell>
                  <Table.Cell class="text-end">
                    <Button variant="ghost" size="sm" disabled={revokingId === invitation.id} onclick={() => revokeInvitation(invitation.id)}>
                      {revokingId === invitation.id ? common_revoking() : common_revoke()}
                    </Button>
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        </AppTableFrame>
      {/if}
    </div>
  {/if}
</AppPage>
