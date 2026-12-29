<script lang="ts">
  import { admin_common_recent_activity } from "#lib/paraglide/messages/admin_common_recent_activity.js";
  import { admin_dashboard_active_users } from "#lib/paraglide/messages/admin_dashboard_active_users.js";
  import { admin_dashboard_item_created } from "#lib/paraglide/messages/admin_dashboard_item_created.js";
  import { admin_dashboard_item_deleted } from "#lib/paraglide/messages/admin_dashboard_item_deleted.js";
  import { admin_dashboard_item_updated } from "#lib/paraglide/messages/admin_dashboard_item_updated.js";
  import { admin_dashboard_items_hint } from "#lib/paraglide/messages/admin_dashboard_items_hint.js";
  import { admin_dashboard_load_failed } from "#lib/paraglide/messages/admin_dashboard_load_failed.js";
  import { admin_dashboard_logged_in } from "#lib/paraglide/messages/admin_dashboard_logged_in.js";
  import { admin_dashboard_member_invited } from "#lib/paraglide/messages/admin_dashboard_member_invited.js";
  import { admin_dashboard_member_removed } from "#lib/paraglide/messages/admin_dashboard_member_removed.js";
  import { admin_dashboard_no_activity } from "#lib/paraglide/messages/admin_dashboard_no_activity.js";
  import { admin_dashboard_org_created } from "#lib/paraglide/messages/admin_dashboard_org_created.js";
  import { admin_dashboard_org_deleted } from "#lib/paraglide/messages/admin_dashboard_org_deleted.js";
  import { admin_dashboard_org_updated } from "#lib/paraglide/messages/admin_dashboard_org_updated.js";
  import { admin_dashboard_posts_hint } from "#lib/paraglide/messages/admin_dashboard_posts_hint.js";
  import { admin_dashboard_registered } from "#lib/paraglide/messages/admin_dashboard_registered.js";
  import { admin_dashboard_share_hint } from "#lib/paraglide/messages/admin_dashboard_share_hint.js";
  import { admin_dashboard_subtitle } from "#lib/paraglide/messages/admin_dashboard_subtitle.js";
  import { admin_dashboard_title } from "#lib/paraglide/messages/admin_dashboard_title.js";
  import { admin_dashboard_users_hint } from "#lib/paraglide/messages/admin_dashboard_users_hint.js";
  import { admin_dashboard_users_hint_suspended } from "#lib/paraglide/messages/admin_dashboard_users_hint_suspended.js";
  import { admin_dashboard_view_all } from "#lib/paraglide/messages/admin_dashboard_view_all.js";
  import { admin_posts_title } from "#lib/paraglide/messages/admin_posts_title.js";
  import { admin_user_items } from "#lib/paraglide/messages/admin_user_items.js";
  import { admin_users_title } from "#lib/paraglide/messages/admin_users_title.js";
  import { time_days_ago } from "#lib/paraglide/messages/time_days_ago.js";
  import { time_hours_ago } from "#lib/paraglide/messages/time_hours_ago.js";
  import { time_just_now } from "#lib/paraglide/messages/time_just_now.js";
  import { time_minutes_ago } from "#lib/paraglide/messages/time_minutes_ago.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import StatCard from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-card.svelte";
  import StatGrid from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-grid.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Card from "@hmziqrs/brand-svelte/ui/card";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import { createQuery } from "@tanstack/svelte-query";

  import { getJson } from "#src/routes/(admin)/_admin/api.ts";

  interface AdminStats {
    audit: { action: string; createdAt: string; entityType: string | null; id: string; userName: string }[];
    items: { active: number; total: number };
    posts: { draft: number; published: number; total: number };
    users: { active: number; newThisWeek: number; suspended: number; total: number };
  }

  const statsQuery = createQuery(() => ({
    queryFn: () => getJson<AdminStats>("/api/admin/stats", admin_dashboard_load_failed()),
    queryKey: ["admin", "stats"],
    retry: 1,
  }));

  function timeAgo(value: string): string {
    const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60_000);
    if (minutes < 1) return time_just_now();
    if (minutes < 60) return time_minutes_ago({ count: minutes });
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return time_hours_ago({ count: hours });
    return time_days_ago({ count: Math.floor(hours / 24) });
  }

  const actionLabels: Record<string, () => string> = {
    "item.create": admin_dashboard_item_created,
    "item.delete": admin_dashboard_item_deleted,
    "item.update": admin_dashboard_item_updated,
    "organization.create": admin_dashboard_org_created,
    "organization.delete": admin_dashboard_org_deleted,
    "organization.member.invite": admin_dashboard_member_invited,
    "organization.member.remove": admin_dashboard_member_removed,
    "organization.update": admin_dashboard_org_updated,
    "user.login": admin_dashboard_logged_in,
    "user.register": admin_dashboard_registered,
  };

  function share(stats: AdminStats): number {
    return stats.users.total > 0 ? Math.round((stats.users.active / stats.users.total) * 100) : 0;
  }
</script>

<AppPage width="wide">
  <div class="flex flex-col gap-8">
    <AppPageHeader title={admin_dashboard_title()} description={admin_dashboard_subtitle()} />
    {#if statsQuery.isPending}
      <Skeleton shape="stats" />
    {:else if statsQuery.isError}
      <ErrorState size="section" title={admin_dashboard_load_failed()} retry onRetry={() => void statsQuery.refetch()} />
    {:else}
      {const stats = $derived(statsQuery.data)}
      <StatGrid columns={4}>
        <StatCard
          label={admin_users_title()}
          value={String(stats.users.total)}
          hint={stats.users.suspended > 0
            ? admin_dashboard_users_hint_suspended({ added: stats.users.newThisWeek, suspended: stats.users.suspended })
            : admin_dashboard_users_hint({ added: stats.users.newThisWeek })}
        />
        <StatCard
          label={admin_posts_title()}
          value={String(stats.posts.total)}
          hint={admin_dashboard_posts_hint({ published: stats.posts.published, drafts: stats.posts.draft })}
        />
        <StatCard
          label={admin_user_items()}
          value={String(stats.items.total)}
          hint={admin_dashboard_items_hint({ active: stats.items.active })}
        />
        <StatCard
          label={admin_dashboard_active_users()}
          value={String(stats.users.active)}
          hint={admin_dashboard_share_hint({ percent: share(stats) })}
        />
      </StatGrid>
      <Card.Root>
        <Card.Header>
          <Card.Title>{admin_common_recent_activity()}</Card.Title>
          <Card.Action>
            <Button variant="link" href={localizeHref("/admin/audit")}>{admin_dashboard_view_all()}</Button>
          </Card.Action>
        </Card.Header>
        <Card.Content>
          {#if stats.audit.length === 0}
            <EmptyState size="inline" title={admin_dashboard_no_activity()} />
          {:else}
            <ul class="divide-border divide-y">
              {#each stats.audit as entry (entry.id)}
                <li class="flex items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <p>
                      <span class="font-medium">{entry.userName}</span>
                      <span class="text-muted-foreground ms-1">{actionLabels[entry.action]?.() ?? entry.action}</span>
                    </p>
                    {#if entry.entityType}
                      <p class="text-muted-foreground text-xs">{entry.entityType}</p>
                    {/if}
                  </div>
                  <span class="text-muted-foreground shrink-0 text-xs">{timeAgo(entry.createdAt)}</span>
                </li>
              {/each}
            </ul>
          {/if}
        </Card.Content>
      </Card.Root>
    {/if}
  </div>
</AppPage>
