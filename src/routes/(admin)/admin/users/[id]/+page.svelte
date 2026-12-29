<script lang="ts">
  import PageTrail from "#lib/app/page-trail.svelte";
  import { nav_admin_users } from "#lib/paraglide/messages/nav_admin_users.js";
  import { admin_common_delete } from "#lib/paraglide/messages/admin_common_delete.js";
  import { admin_common_joined } from "#lib/paraglide/messages/admin_common_joined.js";
  import { admin_common_no } from "#lib/paraglide/messages/admin_common_no.js";
  import { admin_common_recent_activity } from "#lib/paraglide/messages/admin_common_recent_activity.js";
  import { admin_common_updated } from "#lib/paraglide/messages/admin_common_updated.js";
  import { admin_common_yes } from "#lib/paraglide/messages/admin_common_yes.js";
  import { admin_user_display_name } from "#lib/paraglide/messages/admin_user_display_name.js";
  import { admin_user_email_verified } from "#lib/paraglide/messages/admin_user_email_verified.js";
  import { admin_user_items } from "#lib/paraglide/messages/admin_user_items.js";
  import { admin_user_last_login } from "#lib/paraglide/messages/admin_user_last_login.js";
  import { admin_user_load_failed } from "#lib/paraglide/messages/admin_user_load_failed.js";
  import { admin_user_never } from "#lib/paraglide/messages/admin_user_never.js";
  import { admin_user_no_activity } from "#lib/paraglide/messages/admin_user_no_activity.js";
  import { admin_user_organizations } from "#lib/paraglide/messages/admin_user_organizations.js";
  import { admin_user_profile } from "#lib/paraglide/messages/admin_user_profile.js";
  import { admin_user_unnamed } from "#lib/paraglide/messages/admin_user_unnamed.js";
  import { admin_users_activate } from "#lib/paraglide/messages/admin_users_activate.js";
  import { admin_users_delete_body } from "#lib/paraglide/messages/admin_users_delete_body.js";
  import { admin_users_delete_failed } from "#lib/paraglide/messages/admin_users_delete_failed.js";
  import { admin_users_delete_title } from "#lib/paraglide/messages/admin_users_delete_title.js";
  import { admin_users_demote } from "#lib/paraglide/messages/admin_users_demote.js";
  import { admin_users_impersonate } from "#lib/paraglide/messages/admin_users_impersonate.js";
  import { admin_users_promote } from "#lib/paraglide/messages/admin_users_promote.js";
  import { admin_users_role_failed } from "#lib/paraglide/messages/admin_users_role_failed.js";
  import { admin_users_status_failed } from "#lib/paraglide/messages/admin_users_status_failed.js";
  import { admin_users_suspend } from "#lib/paraglide/messages/admin_users_suspend.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import DetailList from "@hmziqrs/brand-svelte/blocks/app/details/detail-list.svelte";
  import DetailSection from "@hmziqrs/brand-svelte/blocks/app/details/detail-section.svelte";
  import StatCard from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-card.svelte";
  import StatGrid from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-grid.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import { createQuery } from "@tanstack/svelte-query";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { formatDate } from "#lib/i18n.svelte.ts";
  import { attempt, confirmed, getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import ImpersonateDialog from "#src/routes/(admin)/_admin/impersonate-dialog.svelte";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";

  interface UserDetail {
    user: {
      createdAt: string;
      displayName: string | null;
      email: string;
      emailVerified: boolean | null;
      id: string;
      lastLoginAt: string | null;
      name: string | null;
      role: string;
      status: string;
      updatedAt: string | null;
    };
    items: number;
    organizations: number;
    audit: { action: string; createdAt: string; entityId: string; entityType: string; id: string }[];
  }

  const userId = $derived(page.params["id"]);

  let impersonateTarget = $state<{ id: string; email: string } | null>(null);
  let showDelete = $state(false);
  let mutationError = $state("");

  const detailQuery = createQuery(() => ({
    queryFn: () => getJson<UserDetail>(`/api/admin/users/${userId}`, admin_user_load_failed()),
    queryKey: ["admin", "users", userId],
    retry: 1,
  }));

  async function patchUser(patch: Record<string, string>, fallback: string) {
    mutationError = await attempt(async () => {
      await send(`/api/admin/users/${userId}`, "PATCH", fallback, patch);
      await detailQuery.refetch();
    });
  }

  function deleteUser() {
    return confirmed(async () => {
      await send(`/api/admin/users/${userId}`, "DELETE", admin_users_delete_failed());
      await goto(localizeHref("/admin/users"));
    });
  }
</script>

<ConfirmAction
  bind:open={showDelete}
  title={admin_users_delete_title()}
  description={admin_users_delete_body()}
  confirmLabel={admin_common_delete()}
  onConfirm={deleteUser}
/>
<ImpersonateDialog bind:target={impersonateTarget} />

<AppPage>
  <div class="flex flex-col gap-6">
    {#if detailQuery.isPending}
      <Skeleton shape="details" />
    {:else if detailQuery.isError}
      <ErrorState size="section" title={admin_user_load_failed()} retry onRetry={() => void detailQuery.refetch()} />
    {:else}
      {const data = $derived(detailQuery.data)}
      {const u = $derived(data.user)}
      {#snippet headerActions()}
        {#if u.role === "admin"}
          <Button variant="outline" size="sm" onclick={() => patchUser({ role: "user" }, admin_users_role_failed())}>
            {admin_users_demote()}
          </Button>
        {:else}
          <Button variant="outline" size="sm" onclick={() => patchUser({ role: "admin" }, admin_users_role_failed())}>
            {admin_users_promote()}
          </Button>
        {/if}
        <Button
          variant="outline"
          size="sm"
          onclick={() => patchUser({ status: u.status === "active" ? "suspended" : "active" }, admin_users_status_failed())}
        >
          {u.status === "active" ? admin_users_suspend() : admin_users_activate()}
        </Button>
        <Button variant="outline" size="sm" onclick={() => (impersonateTarget = u)}>{admin_users_impersonate()}</Button>
        <Button variant="destructive" size="sm" onclick={() => (showDelete = true)}>{admin_common_delete()}</Button>
      {/snippet}
      <AppPageHeader
        title={u.name || u.displayName || admin_user_unnamed()}
        description={u.email} 
        actions={headerActions}
      />
      <PageTrail crumbs={[{ label: nav_admin_users(), href: localizeHref("/admin/users") }, { label: u.name || u.displayName || admin_user_unnamed() }]} />
      <div class="flex gap-2">
        <StatusTag status={u.role} />
        <StatusTag status={u.status} />
      </div>
      {#if mutationError}
        <Notice tone="destructive" title={mutationError} />
      {/if}
      <StatGrid columns={4}>
        <StatCard label={admin_user_items()} value={String(data.items)} />
        <StatCard label={admin_user_organizations()} value={String(data.organizations)} />
        <StatCard label={admin_user_last_login()} value={u.lastLoginAt ? formatDate(u.lastLoginAt) : admin_user_never()} />
        <StatCard label={admin_common_joined()} value={formatDate(u.createdAt)} />
      </StatGrid>
      <DetailSection title={admin_user_profile()}>
        <DetailList
          items={[
            { label: admin_user_display_name(), value: u.displayName || "—" },
            { label: admin_user_email_verified(), value: u.emailVerified ? admin_common_yes() : admin_common_no() },
            { label: admin_common_updated(), value: u.updatedAt ? formatDate(u.updatedAt) : "—" },
          ]}
        />
      </DetailSection>
      <DetailSection title={admin_common_recent_activity()}>
        {#if data.audit.length === 0}
          <EmptyState size="inline" title={admin_user_no_activity()} />
        {:else}
          <ul class="divide-border divide-y">
            {#each data.audit as entry (entry.id)}
              <li class="flex items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p class="font-medium">{entry.action}</p>
                  <p class="text-muted-foreground">{entry.entityType} · <bdi>{entry.entityId.slice(0, 8)}…</bdi></p>
                </div>
                <span class="text-muted-foreground">{formatDate(entry.createdAt)}</span>
              </li>
            {/each}
          </ul>
        {/if}
      </DetailSection>
    {/if}
  </div>
</AppPage>
