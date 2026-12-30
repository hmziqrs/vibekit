<script lang="ts">
  import PageTrail from "#lib/app/page-trail.svelte";
  import { common_cancel } from "#lib/paraglide/messages/common_cancel.js";
  import { common_creating } from "#lib/paraglide/messages/common_creating.js";
  import { common_description } from "#lib/paraglide/messages/common_description.js";
  import { common_invalid_input } from "#lib/paraglide/messages/common_invalid_input.js";
  import { common_name } from "#lib/paraglide/messages/common_name.js";
  import { nav_app_organizations } from "#lib/paraglide/messages/nav_app_organizations.js";
  import { orgs_load_one_failed } from "#lib/paraglide/messages/orgs_load_one_failed.js";
  import { teams_create } from "#lib/paraglide/messages/teams_create.js";
  import { teams_create_failed } from "#lib/paraglide/messages/teams_create_failed.js";
  import { teams_description } from "#lib/paraglide/messages/teams_description.js";
  import { teams_description_placeholder } from "#lib/paraglide/messages/teams_description_placeholder.js";
  import { teams_empty } from "#lib/paraglide/messages/teams_empty.js";
  import { teams_empty_hint } from "#lib/paraglide/messages/teams_empty_hint.js";
  import { teams_load_failed } from "#lib/paraglide/messages/teams_load_failed.js";
  import { teams_name_placeholder } from "#lib/paraglide/messages/teams_name_placeholder.js";
  import { teams_new } from "#lib/paraglide/messages/teams_new.js";
  import { teams_title } from "#lib/paraglide/messages/teams_title.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import * as Table from "@hmziqrs/brand-svelte/ui/table";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { Textarea } from "@hmziqrs/brand-svelte/ui/textarea";
  import FieldRow from "@hmziqrs/brand-svelte/blocks/app/settings/field-row.svelte";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import AppTableFrame from "@hmziqrs/brand-svelte/blocks/app/table/app-table-frame.svelte";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

  import { page } from "$app/state";
  import { hasTeamPermission, type OrgRole } from "#lib/permissions.ts";
  import { createTeamSchema } from "#lib/domains/orgs/contract.ts";
  import { errorText, request } from "#src/routes/(app)/errors.ts";

  interface Team {
    description: string | null;
    id: string;
    name: string;
  }

  interface OrgData {
    membership: { role: OrgRole };
    organization: { name: string };
  }

  let showCreateForm = $state(false);
  let createName = $state("");
  let createDescription = $state("");
  let creating = $state(false);
  let error = $state("");
  const queryClient = useQueryClient();

  const orgId = page.params["id"];

  const orgQuery = createQuery(() => ({
    queryFn: () => request<OrgData>(`/api/orgs/${orgId}`, orgs_load_one_failed()),
    queryKey: ["organization", orgId],
  }));

  const teamsQuery = createQuery(() => ({
    queryFn: async () => (await request<{ teams: Team[] }>(`/api/orgs/${orgId}/teams`, teams_load_failed())).teams,
    queryKey: ["teams", orgId],
  }));

  const canCreate = $derived(
    orgQuery.data ? hasTeamPermission(orgQuery.data.membership.role, null, "team.create") : false,
  );

  async function createTeam(event: SubmitEvent) {
    event.preventDefault();
    error = "";
    const parsed = createTeamSchema.safeParse({ description: createDescription || undefined, name: createName });
    if (!parsed.success) {
      error = parsed.error.issues[0]?.message ?? common_invalid_input();
      return;
    }
    creating = true;
    try {
      await request(`/api/orgs/${orgId}/teams`, teams_create_failed(), "POST", parsed.data);
      await queryClient.invalidateQueries({ queryKey: ["teams", orgId] });
      createName = "";
      createDescription = "";
      showCreateForm = false;
    } catch (caught) {
      error = errorText(caught, teams_create_failed());
    } finally {
      creating = false;
    }
  }
</script>

<AppPage>
  <div class="flex flex-col gap-6">
    {#if orgQuery.isPending}
      <Skeleton shape="details" />
    {:else if orgQuery.error}
      <ErrorState size="compact" title={orgs_load_one_failed()} retry onRetry={() => void orgQuery.refetch()} />
    {:else}
      {#snippet actions()}
        {#if canCreate}
          <Button onclick={() => (showCreateForm = !showCreateForm)}>
            {showCreateForm ? common_cancel() : teams_new()}
          </Button>
        {/if}
      {/snippet}
      <AppPageHeader
        title={teams_title()}
        description={teams_description()} 
        {actions}
      />
      <PageTrail crumbs={[
          { label: nav_app_organizations(), href: localizeHref("/app/organizations") },
          { label: orgQuery.data?.organization.name ?? "…", href: localizeHref(`/app/organizations/${orgId}`) },
          { label: teams_title() },
        ]} />
    {/if}

    {#if showCreateForm}
      <SettingsSection title={teams_create()}>
        <div class="p-4">
          <form onsubmit={createTeam} class="flex flex-col gap-4">
            {#if error}
              <Notice tone="destructive" title={error} />
            {/if}
            <FieldRow for="team-name" label={common_name()}>
              {#snippet control()}
                <Input id="team-name" bind:value={createName} placeholder={teams_name_placeholder()} required />
              {/snippet}
            </FieldRow>
            <FieldRow for="team-desc" label={common_description()}>
              {#snippet control()}
                <Textarea id="team-desc" bind:value={createDescription} rows={3} placeholder={teams_description_placeholder()} />
              {/snippet}
            </FieldRow>
            <div>
              <Button type="submit" disabled={creating || !createName.trim()}>
                {creating ? common_creating() : teams_create()}
              </Button>
            </div>
          </form>
        </div>
      </SettingsSection>
    {/if}

    {#if teamsQuery.isPending}
      <Skeleton shape="table" rows={3} />
    {:else if teamsQuery.isError}
      <ErrorState size="compact" title={teams_load_failed()} retry onRetry={() => void teamsQuery.refetch()} />
    {:else if teamsQuery.data?.length === 0}
      <EmptyState title={teams_empty()} description={teams_empty_hint()} />
    {:else}
      <AppTableFrame>
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>{common_name()}</Table.Head>
              <Table.Head>{common_description()}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each teamsQuery.data ?? [] as team (team.id)}
              <Table.Row>
                <Table.Cell><a href={localizeHref(`/app/organizations/${orgId}/teams/${team.id}`)} class="font-medium">{team.name}</a></Table.Cell>
                <Table.Cell>{team.description ?? ""}</Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </AppTableFrame>
    {/if}
  </div>
</AppPage>
