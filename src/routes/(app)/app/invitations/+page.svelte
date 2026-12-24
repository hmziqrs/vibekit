<script lang="ts">
  import { common_actions } from "#lib/paraglide/messages/common_actions.js";
  import { common_expires } from "#lib/paraglide/messages/common_expires.js";
  import { common_organization } from "#lib/paraglide/messages/common_organization.js";
  import { common_role } from "#lib/paraglide/messages/common_role.js";
  import { invitations_accept } from "#lib/paraglide/messages/invitations_accept.js";
  import { invitations_accept_failed } from "#lib/paraglide/messages/invitations_accept_failed.js";
  import { invitations_decline } from "#lib/paraglide/messages/invitations_decline.js";
  import { invitations_decline_failed } from "#lib/paraglide/messages/invitations_decline_failed.js";
  import { invitations_declining } from "#lib/paraglide/messages/invitations_declining.js";
  import { invitations_description } from "#lib/paraglide/messages/invitations_description.js";
  import { invitations_empty } from "#lib/paraglide/messages/invitations_empty.js";
  import { invitations_empty_hint } from "#lib/paraglide/messages/invitations_empty_hint.js";
  import { invitations_load_failed } from "#lib/paraglide/messages/invitations_load_failed.js";
  import { nav_app_invitations } from "#lib/paraglide/messages/nav_app_invitations.js";
  import { shell_accepting } from "#lib/paraglide/messages/shell_accepting.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import * as Table from "@hmziqrs/brand-svelte/ui/table";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import AppTableFrame from "@hmziqrs/brand-svelte/blocks/app/table/app-table-frame.svelte";
  import { useSession } from "#lib/auth-client.ts";
  import { formatDate } from "#lib/i18n.svelte.ts";
  import { errorText, request } from "#src/routes/(app)/errors.ts";
  import { roleLabel } from "#src/routes/(app)/labels.ts";

  const session = useSession();

  interface Invitation {
    expiresAt: string;
    id: string;
    organizationName: string;
    role: string;
    token: string;
  }

  let invitations = $state<Invitation[]>([]);
  let loading = $state(true);
  let loadError = $state("");
  let actionError = $state("");
  let acceptingId = $state<string | null>(null);
  let decliningId = $state<string | null>(null);

  $effect(() => {
    if ($session.data?.user) void loadInvitations();
  });

  async function loadInvitations() {
    loading = true;
    loadError = "";
    try {
      const data = await request<{ invitations?: Invitation[] }>("/api/invitations", invitations_load_failed());
      invitations = data.invitations ?? [];
    } catch (error) {
      loadError = errorText(error, invitations_load_failed());
    } finally {
      loading = false;
    }
  }

  async function respond(invitation: Invitation, action: "accept" | "decline") {
    actionError = "";
    const fallback = action === "accept" ? invitations_accept_failed() : invitations_decline_failed();
    try {
      await request(`/api/invitations/${invitation.token}/${action}`, fallback, "POST");
      invitations = invitations.filter((other) => other.id !== invitation.id);
    } catch (error) {
      actionError = errorText(error, fallback);
    }
  }

  async function accept(invitation: Invitation) {
    acceptingId = invitation.id;
    await respond(invitation, "accept");
    acceptingId = null;
  }

  async function decline(invitation: Invitation) {
    decliningId = invitation.id;
    await respond(invitation, "decline");
    decliningId = null;
  }
</script>

<AppPage width="narrow">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={nav_app_invitations()} description={invitations_description()} />
    {#if actionError}
      <Notice tone="destructive" title={actionError} />
    {/if}
    {#if loading}
      <Skeleton shape="table-rows" rows={3} />
    {:else if loadError}
      <ErrorState size="compact" title={loadError} retry onRetry={loadInvitations} />
    {:else if invitations.length === 0}
      <EmptyState title={invitations_empty()} description={invitations_empty_hint()} />
    {:else}
      <AppTableFrame>
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>{common_organization()}</Table.Head>
              <Table.Head>{common_role()}</Table.Head>
              <Table.Head>{common_expires()}</Table.Head>
              <Table.Head class="text-end">{common_actions()}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each invitations as invitation (invitation.id)}
              {const busy = $derived(acceptingId === invitation.id || decliningId === invitation.id)}
              <Table.Row>
                <Table.Cell class="font-medium">{invitation.organizationName}</Table.Cell>
                <Table.Cell>{roleLabel(invitation.role)}</Table.Cell>
                <Table.Cell>{formatDate(invitation.expiresAt, { day: "numeric", month: "short", year: "numeric" })}</Table.Cell>
                <Table.Cell class="text-end">
                  <Button size="sm" onclick={() => accept(invitation)} disabled={busy}>
                    {acceptingId === invitation.id ? shell_accepting() : invitations_accept()}
                  </Button>
                  <Button size="sm" variant="outline" onclick={() => decline(invitation)} disabled={busy}>
                    {decliningId === invitation.id ? invitations_declining() : invitations_decline()}
                  </Button>
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </AppTableFrame>
    {/if}
  </div>
</AppPage>
