<script lang="ts">
  import PageTrail from "#lib/app/page-trail.svelte";
  import { common_cancel } from "#lib/paraglide/messages/common_cancel.js";
  import { common_danger_zone } from "#lib/paraglide/messages/common_danger_zone.js";
  import { common_description } from "#lib/paraglide/messages/common_description.js";
  import { common_general } from "#lib/paraglide/messages/common_general.js";
  import { common_invalid_input } from "#lib/paraglide/messages/common_invalid_input.js";
  import { common_save_changes } from "#lib/paraglide/messages/common_save_changes.js";
  import { common_saving } from "#lib/paraglide/messages/common_saving.js";
  import { common_settings_saved } from "#lib/paraglide/messages/common_settings_saved.js";
  import { common_slug } from "#lib/paraglide/messages/common_slug.js";
  import { members_load_failed } from "#lib/paraglide/messages/members_load_failed.js";
  import { nav_app_organizations } from "#lib/paraglide/messages/nav_app_organizations.js";
  import { nav_app_settings } from "#lib/paraglide/messages/nav_app_settings.js";
  import { orgs_delete_confirm } from "#lib/paraglide/messages/orgs_delete_confirm.js";
  import { orgs_delete_description } from "#lib/paraglide/messages/orgs_delete_description.js";
  import { orgs_delete_failed } from "#lib/paraglide/messages/orgs_delete_failed.js";
  import { orgs_delete_title } from "#lib/paraglide/messages/orgs_delete_title.js";
  import { orgs_description_placeholder } from "#lib/paraglide/messages/orgs_description_placeholder.js";
  import { orgs_load_one_failed } from "#lib/paraglide/messages/orgs_load_one_failed.js";
  import { orgs_name_label } from "#lib/paraglide/messages/orgs_name_label.js";
  import { orgs_settings_title } from "#lib/paraglide/messages/orgs_settings_title.js";
  import { orgs_slug_generated } from "#lib/paraglide/messages/orgs_slug_generated.js";
  import { orgs_transfer_choose } from "#lib/paraglide/messages/orgs_transfer_choose.js";
  import { orgs_transfer_description } from "#lib/paraglide/messages/orgs_transfer_description.js";
  import { orgs_transfer_failed } from "#lib/paraglide/messages/orgs_transfer_failed.js";
  import { orgs_transfer_new_owner } from "#lib/paraglide/messages/orgs_transfer_new_owner.js";
  import { orgs_transfer_none } from "#lib/paraglide/messages/orgs_transfer_none.js";
  import { orgs_transfer_select } from "#lib/paraglide/messages/orgs_transfer_select.js";
  import { orgs_transfer_title } from "#lib/paraglide/messages/orgs_transfer_title.js";
  import { orgs_transferring } from "#lib/paraglide/messages/orgs_transferring.js";
  import { orgs_update_failed } from "#lib/paraglide/messages/orgs_update_failed.js";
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
  import { updateOrganizationSchema } from "#lib/validators/organization.ts";
  import { attempt, errorText, request } from "#src/routes/(app)/errors.ts";
  import FieldSelect from "#src/routes/(app)/field-select.svelte";
  import { roleLabel } from "#src/routes/(app)/labels.ts";

  interface OrgDetail {
    membership: { role: string };
    organization: { description: string | null; id: string; name: string; slug: string };
  }

  interface OrgMember {
    email: string;
    name: string;
    role: string;
    userId: string;
  }

  let editName = $state("");
  let editDescription = $state("");
  let saving = $state(false);
  let saveError = $state("");
  let saveSuccess = $state(false);
  let loaded = $state(false);
  let deleteOpen = $state(false);
  let showTransferDialog = $state(false);
  let transferTargetId = $state("");
  let transferring = $state(false);
  let transferError = $state("");

  const orgId = $derived(page.params["id"]);
  const queryClient = useQueryClient();

  const orgQuery = createQuery(() => ({
    queryFn: () => request<OrgDetail>(`/api/orgs/${orgId}`, orgs_load_one_failed()),
    queryKey: ["organization", orgId],
  }));

  $effect(() => {
    if (orgQuery.data && !loaded) {
      editName = orgQuery.data.organization.name;
      editDescription = orgQuery.data.organization.description ?? "";
      loaded = true;
    }
  });

  const membersQuery = createQuery(() => ({
    enabled: orgQuery.data?.membership.role === "owner",
    queryFn: async () =>
      (await request<{ members: OrgMember[] }>(`/api/orgs/${orgId}/members`, members_load_failed())).members,
    queryKey: ["organization-members-settings", orgId],
  }));

  const transferableMembers = $derived((membersQuery.data ?? []).filter((m) => m.role !== "owner"));
  const transferOptions = $derived([
    { value: "", label: orgs_transfer_choose(), disabled: true },
    ...transferableMembers.map((m) => ({ value: m.userId, label: `${m.name || m.email} (${roleLabel(m.role)})` })),
  ]);

  async function saveSettings(event: SubmitEvent) {
    event.preventDefault();
    saveError = "";
    saveSuccess = false;
    const parsed = updateOrganizationSchema.safeParse({ description: editDescription || null, name: editName });
    if (!parsed.success) {
      saveError = parsed.error.issues[0]?.message ?? common_invalid_input();
      return;
    }
    saving = true;
    try {
      await request(`/api/orgs/${orgId}`, orgs_update_failed(), "PATCH", parsed.data);
      await queryClient.invalidateQueries({ queryKey: ["organization", orgId] });
      await queryClient.invalidateQueries({ queryKey: ["organizations"] });
      saveSuccess = true;
    } catch (error) {
      saveError = errorText(error, orgs_update_failed());
    } finally {
      saving = false;
    }
  }

  function deleteOrg() {
    return attempt(async () => {
      await request(`/api/orgs/${orgId}`, orgs_delete_failed(), "DELETE");
      await queryClient.invalidateQueries({ queryKey: ["organizations"] });
      await goto(localizeHref("/app/organizations"));
    }, orgs_delete_failed());
  }

  function cancelTransfer() {
    showTransferDialog = false;
    transferTargetId = "";
    transferError = "";
  }

  async function transferOwnership() {
    if (!transferTargetId) return;
    transferring = true;
    transferError = "";
    try {
      await request(`/api/orgs/${orgId}/transfer-ownership`, orgs_transfer_failed(), "POST", {
        newOwnerId: transferTargetId,
      });
      await queryClient.invalidateQueries({ queryKey: ["organization", orgId] });
      cancelTransfer();
      await goto(localizeHref(`/app/organizations/${orgId}`));
    } catch (error) {
      transferError = errorText(error, orgs_transfer_failed());
    } finally {
      transferring = false;
    }
  }
</script>

<AppPage width="narrow">
  {#if orgQuery.isPending}
    <Skeleton shape="details" />
  {:else if orgQuery.isError}
    <ErrorState size="compact" title={orgs_load_one_failed()} retry onRetry={() => void orgQuery.refetch()} />
  {:else if orgQuery.data}
    {const org = $derived(orgQuery.data.organization)}
    <ConfirmAction
      bind:open={deleteOpen}
      title={orgs_delete_title()}
      description={orgs_delete_confirm({ name: org.name })}
      confirmLabel={orgs_delete_title()}
      onConfirm={deleteOrg}
    />
    <div class="flex flex-col gap-6">
      <AppPageHeader
        title={orgs_settings_title()} 
      />
      <PageTrail crumbs={[
          { label: nav_app_organizations(), href: localizeHref("/app/organizations") },
          { label: org.name, href: localizeHref(`/app/organizations/${org.id}`) },
          { label: nav_app_settings() },
        ]} />

      <SettingsSection title={common_general()}>
        <div class="p-4">
          <form onsubmit={saveSettings} class="flex flex-col gap-4">
            {#if saveError}
              <Notice tone="destructive" title={saveError} />
            {/if}
            {#if saveSuccess}
              <Notice tone="success" title={common_settings_saved()} />
            {/if}
            <FieldRow for="edit-name" label={orgs_name_label()}>
              {#snippet control()}
                <Input id="edit-name" bind:value={editName} required />
              {/snippet}
            </FieldRow>
            <FieldRow for="edit-desc" label={common_description()}>
              {#snippet control()}
                <Textarea id="edit-desc" bind:value={editDescription} rows={3} placeholder={orgs_description_placeholder()} />
              {/snippet}
            </FieldRow>
            <p class="text-sm text-muted-foreground">
              {common_slug()}: <bdi dir="ltr">/{org.slug}</bdi> · {orgs_slug_generated()}
            </p>
            <div>
              <Button type="submit" disabled={saving || !editName.trim()}>
                {saving ? common_saving() : common_save_changes()}
              </Button>
            </div>
          </form>
        </div>
      </SettingsSection>

      {#if orgQuery.data.membership.role === "owner"}
        <SettingsSection title={orgs_transfer_title()} description={orgs_transfer_description()}>
          <div class="p-4">
            {#if transferableMembers.length === 0}
              <p class="text-sm text-muted-foreground">{orgs_transfer_none()}</p>
            {:else if showTransferDialog}
              <div class="flex flex-col gap-3">
                <p class="text-sm">{orgs_transfer_select({ name: org.name })}</p>
                <FieldSelect bind:value={transferTargetId} options={transferOptions} aria-label={orgs_transfer_new_owner()} />
                {#if transferError}
                  <Notice tone="destructive" title={transferError} />
                {/if}
                <div class="flex gap-3">
                  <Button onclick={transferOwnership} disabled={transferring || !transferTargetId}>
                    {transferring ? orgs_transferring() : orgs_transfer_title()}
                  </Button>
                  <Button variant="outline" onclick={cancelTransfer}>{common_cancel()}</Button>
                </div>
              </div>
            {:else}
              <div><Button variant="outline" onclick={() => (showTransferDialog = true)}>{orgs_transfer_title()}</Button></div>
            {/if}
          </div>
        </SettingsSection>

        <SettingsSection title={common_danger_zone()} description={orgs_delete_description()} tone="destructive">
          <div class="p-4">
            <div><Button variant="destructive" onclick={() => (deleteOpen = true)}>{orgs_delete_title()}</Button></div>
          </div>
        </SettingsSection>
      {/if}
    </div>
  {/if}
</AppPage>
