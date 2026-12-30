<script lang="ts">
  import { activity_account_export } from "#lib/paraglide/messages/activity_account_export.js";
  import { activity_item_create } from "#lib/paraglide/messages/activity_item_create.js";
  import { activity_item_delete } from "#lib/paraglide/messages/activity_item_delete.js";
  import { activity_item_update } from "#lib/paraglide/messages/activity_item_update.js";
  import { common_dismiss } from "#lib/paraglide/messages/common_dismiss.js";
  import { dashboard_active_items } from "#lib/paraglide/messages/dashboard_active_items.js";
  import { dashboard_activity_failed } from "#lib/paraglide/messages/dashboard_activity_failed.js";
  import { dashboard_description } from "#lib/paraglide/messages/dashboard_description.js";
  import { dashboard_edit_profile } from "#lib/paraglide/messages/dashboard_edit_profile.js";
  import { dashboard_new_item } from "#lib/paraglide/messages/dashboard_new_item.js";
  import { dashboard_no_activity } from "#lib/paraglide/messages/dashboard_no_activity.js";
  import { dashboard_recent_activity } from "#lib/paraglide/messages/dashboard_recent_activity.js";
  import { dashboard_recent_items } from "#lib/paraglide/messages/dashboard_recent_items.js";
  import { dashboard_stats_failed } from "#lib/paraglide/messages/dashboard_stats_failed.js";
  import { dashboard_this_week } from "#lib/paraglide/messages/dashboard_this_week.js";
  import { dashboard_total_created } from "#lib/paraglide/messages/dashboard_total_created.js";
  import { dashboard_welcome } from "#lib/paraglide/messages/dashboard_welcome.js";
  import { dashboard_welcome_banner } from "#lib/paraglide/messages/dashboard_welcome_banner.js";
  import { items_create_first } from "#lib/paraglide/messages/items_create_first.js";
  import { items_empty } from "#lib/paraglide/messages/items_empty.js";
  import { items_load_failed } from "#lib/paraglide/messages/items_load_failed.js";
  import { role_user } from "#lib/paraglide/messages/role_user.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import StatCard from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-card.svelte";
  import StatGrid from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-grid.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import * as Card from "@hmziqrs/brand-svelte/ui/card";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import Plus from "@lucide/svelte/icons/plus";
  import { createQuery } from "@tanstack/svelte-query";
  import { getContext } from "svelte";

  import { page } from "$app/state";
  import type { AuthContext } from "#lib/auth.svelte.ts";
  import { formatDate } from "#lib/i18n.svelte.ts";
  import { formatTimeAgo } from "#lib/notification-utils.ts";
  import type { ItemData } from "#lib/types.ts";
  import { request } from "#src/routes/(app)/errors.ts";
  import { statusLabel, statusTone } from "#src/routes/(app)/labels.ts";

  const auth = getContext<AuthContext>("auth");
  const userName = $derived(auth.user?.name ?? role_user());
  let showWelcomeBanner = $state(page.url.searchParams.get("onboarded") === "true");

  interface Stats {
    activeItems: number;
    itemsThisWeek: number;
    totalItems: number;
  }

  interface AuditEntry {
    action: string;
    createdAt: string;
    id: string;
  }

  const statsQuery = createQuery(() => ({
    queryFn: () => request<Stats>("/api/stats", dashboard_stats_failed()),
    queryKey: ["stats"],
  }));

  const itemsQuery = createQuery(() => ({
    queryFn: async () => (await request<{ items: ItemData[] }>("/api/items?status=active", items_load_failed())).items,
    queryKey: ["items", "recent"],
  }));

  const activityQuery = createQuery(() => ({
    queryFn: async () =>
      (await request<{ entries: AuditEntry[] }>("/api/audit-log?limit=10", dashboard_activity_failed())).entries,
    queryKey: ["audit-log"],
  }));

  const stats = $derived([
    { label: dashboard_active_items(), value: statsQuery.data?.activeItems },
    { label: dashboard_total_created(), value: statsQuery.data?.totalItems },
    { label: dashboard_this_week(), value: statsQuery.data?.itemsThisWeek },
  ]);

  function actionLabel(action: string) {
    const labels: Record<string, () => string> = {
      "account.export": () => activity_account_export(),
      "item.create": () => activity_item_create(),
      "item.delete": () => activity_item_delete(),
      "item.update": () => activity_item_update(),
    };
    return labels[action]?.() ?? action;
  }
</script>

<AppPage>
  <div class="flex flex-col gap-6">
    {#snippet headerActions()}
      <Button href={localizeHref("/app/items/new")}><Plus class="lucide" aria-hidden="true" />{dashboard_new_item()}</Button>
      <Button href={localizeHref("/app/profile")} variant="outline">{dashboard_edit_profile()}</Button>
    {/snippet}
    <AppPageHeader
      title={dashboard_welcome({ name: userName })}
      description={dashboard_description()}
      actions={headerActions}
    />

    {#if showWelcomeBanner}
      <Notice tone="success" title={dashboard_welcome_banner()}>
        {#snippet actions()}
          <Button size="sm" variant="ghost" onclick={() => (showWelcomeBanner = false)}>{common_dismiss()}</Button>
        {/snippet}
      </Notice>
    {/if}

    {#if statsQuery.error}
      <ErrorState size="compact" title={dashboard_stats_failed()} retry onRetry={() => void statsQuery.refetch()} />
    {:else}
      <StatGrid columns={3}>
        {#each stats as stat (stat.label)}
          <StatCard
            label={stat.label}
            value={String(stat.value ?? 0)}
            status={statsQuery.isPending ? "pending" : "success"}
          />
        {/each}
      </StatGrid>
    {/if}

    <Card.Root>
      <Card.Header><Card.Title>{dashboard_recent_items()}</Card.Title></Card.Header>
      <Card.Content>
        {#if itemsQuery.isPending}
          <Skeleton shape="details" rows={5} />
        {:else if itemsQuery.error}
          <ErrorState size="compact" title={items_load_failed()} retry onRetry={() => void itemsQuery.refetch()} />
        {:else if !itemsQuery.data?.length}
          <EmptyState title={items_empty()}>
            {#snippet actions()}
              <Button href={localizeHref("/app/items/new")}>{items_create_first()}</Button>
            {/snippet}
          </EmptyState>
        {:else}
          <ul class="flex flex-col divide-y divide-border">
            {#each itemsQuery.data.slice(0, 5) as item (item.id)}
              <li>
                <a href={localizeHref(`/app/items/${item.id}/edit`)} class="flex items-center justify-between gap-3 py-3">
                  <span class="min-w-0">
                    <span class="block truncate text-sm font-medium">{item.name}</span>
                    <span class="block text-xs text-muted-foreground">
                      {formatDate(item.createdAt, { day: "numeric", month: "short", year: "numeric" })}
                    </span>
                  </span>
                  <Tag tone={statusTone(item.status)}>{statusLabel(item.status)}</Tag>
                </a>
              </li>
            {/each}
          </ul>
        {/if}
      </Card.Content>
    </Card.Root>

    <Card.Root>
      <Card.Header><Card.Title>{dashboard_recent_activity()}</Card.Title></Card.Header>
      <Card.Content>
        {#if activityQuery.isPending}
          <Skeleton shape="details" rows={4} />
        {:else if activityQuery.error}
          <ErrorState
            size="compact"
            title={dashboard_activity_failed()}
            retry
            onRetry={() => void activityQuery.refetch()}
          />
        {:else if !activityQuery.data?.length}
          <EmptyState size="inline" title={dashboard_no_activity()} />
        {:else}
          <ul class="flex flex-col gap-3">
            {#each activityQuery.data.slice(0, 8) as entry (entry.id)}
              <li class="flex items-center justify-between gap-3">
                <span class="text-sm">{actionLabel(entry.action)}</span>
                <span class="text-xs text-muted-foreground">{formatTimeAgo(entry.createdAt)}</span>
              </li>
            {/each}
          </ul>
        {/if}
      </Card.Content>
    </Card.Root>
  </div>
</AppPage>
