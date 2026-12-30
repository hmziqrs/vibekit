<script lang="ts">
  import { common_cancel } from "#lib/paraglide/messages/common_cancel.js";
  import { common_creating } from "#lib/paraglide/messages/common_creating.js";
  import { common_description } from "#lib/paraglide/messages/common_description.js";
  import { common_invalid_input } from "#lib/paraglide/messages/common_invalid_input.js";
  import { common_name } from "#lib/paraglide/messages/common_name.js";
  import { common_role } from "#lib/paraglide/messages/common_role.js";
  import { common_slug } from "#lib/paraglide/messages/common_slug.js";
  import { nav_app_organizations } from "#lib/paraglide/messages/nav_app_organizations.js";
  import { orgs_create } from "#lib/paraglide/messages/orgs_create.js";
  import { orgs_create_failed } from "#lib/paraglide/messages/orgs_create_failed.js";
  import { orgs_description } from "#lib/paraglide/messages/orgs_description.js";
  import { orgs_description_placeholder } from "#lib/paraglide/messages/orgs_description_placeholder.js";
  import { orgs_empty } from "#lib/paraglide/messages/orgs_empty.js";
  import { orgs_empty_hint } from "#lib/paraglide/messages/orgs_empty_hint.js";
  import { orgs_load_failed } from "#lib/paraglide/messages/orgs_load_failed.js";
  import { orgs_name_placeholder } from "#lib/paraglide/messages/orgs_name_placeholder.js";
  import { orgs_new } from "#lib/paraglide/messages/orgs_new.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import * as Table from "@hmziqrs/brand-svelte/ui/table";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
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

  import { createOrganizationSchema } from "#lib/validators/organization.ts";
  import { errorText, request } from "#src/routes/(app)/errors.ts";
  import { roleLabel } from "#src/routes/(app)/labels.ts";

  interface OrgMembership {
    description: string | null;
    id: string;
    name: string;
    role: string;
    slug: string;
  }

  let showCreateForm = $state(false);
  let createName = $state("");
  let createDescription = $state("");
  let creating = $state(false);
  let error = $state("");
  const queryClient = useQueryClient();

  const orgsQuery = createQuery(() => ({
    queryFn: async () =>
      (await request<{ organizations: OrgMembership[] }>("/api/orgs", orgs_load_failed())).organizations,
    queryKey: ["organizations"],
  }));

  async function createOrg(event: SubmitEvent) {
    event.preventDefault();
    error = "";
    const parsed = createOrganizationSchema.safeParse({
      description: createDescription || undefined,
      name: createName,
    });
    if (!parsed.success) {
      error = parsed.error.issues[0]?.message ?? common_invalid_input();
      return;
    }
    creating = true;
    try {
      await request("/api/orgs", orgs_create_failed(), "POST", parsed.data);
      await queryClient.invalidateQueries({ queryKey: ["organizations"] });
      createName = "";
      createDescription = "";
      showCreateForm = false;
    } catch (caught) {
      error = errorText(caught, orgs_create_failed());
    } finally {
      creating = false;
    }
  }
</script>

<AppPage>
  <div class="flex flex-col gap-6">
    {#snippet actions()}
      <Button onclick={() => (showCreateForm = !showCreateForm)}>
        {showCreateForm ? common_cancel() : orgs_new()}
      </Button>
    {/snippet}
    <AppPageHeader title={nav_app_organizations()} description={orgs_description()} {actions} />

    {#if showCreateForm}
      <SettingsSection title={orgs_create()}>
        <div class="p-4">
          <form onsubmit={createOrg} class="flex flex-col gap-4">
            {#if error}
              <Notice tone="destructive" title={error} />
            {/if}
            <FieldRow for="org-name" label={common_name()}>
              {#snippet control()}
                <Input id="org-name" bind:value={createName} placeholder={orgs_name_placeholder()} required />
              {/snippet}
            </FieldRow>
            <FieldRow for="org-desc" label={common_description()}>
              {#snippet control()}
                <Textarea id="org-desc" bind:value={createDescription} rows={3} placeholder={orgs_description_placeholder()} />
              {/snippet}
            </FieldRow>
            <div>
              <Button type="submit" disabled={creating || !createName.trim()}>
                {creating ? common_creating() : orgs_create()}
              </Button>
            </div>
          </form>
        </div>
      </SettingsSection>
    {/if}

    {#if orgsQuery.isPending}
      <Skeleton shape="table" rows={3} />
    {:else if orgsQuery.isError}
      <ErrorState size="compact" title={orgs_load_failed()} retry onRetry={() => void orgsQuery.refetch()} />
    {:else if orgsQuery.data?.length === 0}
      <EmptyState title={orgs_empty()} description={orgs_empty_hint()} />
    {:else}
      <AppTableFrame>
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>{common_name()}</Table.Head>
              <Table.Head>{common_role()}</Table.Head>
              <Table.Head>{common_slug()}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each orgsQuery.data ?? [] as org (org.id)}
              <Table.Row>
                <Table.Cell>
                  <a href={localizeHref(`/app/organizations/${org.id}`)} class="block font-medium">{org.name}</a>
                  {#if org.description}
                    <span class="block text-sm text-muted-foreground">{org.description}</span>
                  {/if}
                </Table.Cell>
                <Table.Cell><Tag>{roleLabel(org.role)}</Tag></Table.Cell>
                <Table.Cell><bdi dir="ltr">/{org.slug}</bdi></Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </AppTableFrame>
    {/if}
  </div>
</AppPage>
