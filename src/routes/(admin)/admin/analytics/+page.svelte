<script lang="ts">
  import PageTrail from "#lib/app/page-trail.svelte";
  import { nav_admin_blog } from "#lib/paraglide/messages/nav_admin_blog.js";
  import { admin_analytics_all_time } from "#lib/paraglide/messages/admin_analytics_all_time.js";
  import { admin_analytics_completion } from "#lib/paraglide/messages/admin_analytics_completion.js";
  import { admin_analytics_days } from "#lib/paraglide/messages/admin_analytics_days.js";
  import { admin_analytics_load_failed } from "#lib/paraglide/messages/admin_analytics_load_failed.js";
  import { admin_analytics_no_views } from "#lib/paraglide/messages/admin_analytics_no_views.js";
  import { admin_analytics_range } from "#lib/paraglide/messages/admin_analytics_range.js";
  import { admin_analytics_referrers } from "#lib/paraglide/messages/admin_analytics_referrers.js";
  import { admin_analytics_title } from "#lib/paraglide/messages/admin_analytics_title.js";
  import { admin_analytics_top_posts } from "#lib/paraglide/messages/admin_analytics_top_posts.js";
  import { admin_analytics_total_views } from "#lib/paraglide/messages/admin_analytics_total_views.js";
  import { admin_analytics_unique_visitors } from "#lib/paraglide/messages/admin_analytics_unique_visitors.js";
  import { admin_analytics_views } from "#lib/paraglide/messages/admin_analytics_views.js";
  import { admin_comments_post } from "#lib/paraglide/messages/admin_comments_post.js";
  import { admin_newsletter_source } from "#lib/paraglide/messages/admin_newsletter_source.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import StatCard from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-card.svelte";
  import StatGrid from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-grid.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import TabStrip from "@hmziqrs/brand-svelte/components/tab-strip.svelte";
  import { createQuery } from "@tanstack/svelte-query";

  import { formatNumber } from "#lib/i18n.svelte.ts";
  import { getJson } from "#src/routes/(admin)/_admin/api.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import { param, setQuery } from "#src/routes/(admin)/_admin/query.ts";

  interface TopPost {
    slug: string;
    title: string;
    views: number;
  }

  interface Referrer {
    count: number;
    domain: string;
  }

  interface Overview {
    avgCompletion: number;
    referrers: Referrer[];
    topPosts: TopPost[];
    totalViews: number;
    uniqueVisitors: number;
  }

  const days = $derived(param("days", "30"));

  const overviewQuery = createQuery(() => ({
    queryFn: () =>
      getJson<Overview>(`/api/admin/analytics/overview?days=${encodeURIComponent(days)}`, admin_analytics_load_failed()),
    queryKey: ["admin", "analytics", "overview", { days }],
    retry: 1,
  }));

  function compact(value: number | undefined): string {
    return value === undefined ? "—" : formatNumber(value, { notation: "compact" });
  }

  const ranges = $derived([
    { value: "7", label: admin_analytics_days({ days: 7 }) },
    { value: "30", label: admin_analytics_days({ days: 30 }) },
    { value: "90", label: admin_analytics_days({ days: 90 }) },
    { value: "365", label: admin_analytics_all_time() },
  ]);

  const postRows = $derived((overviewQuery.data?.topPosts ?? []).map((post) => ({ ...post, id: post.slug })));
  const referrerRows = $derived((overviewQuery.data?.referrers ?? []).map((ref) => ({ ...ref, id: ref.domain })));
</script>

{#snippet postCell(row: TopPost, key: string)}
  {#if key === "post"}
    <a href={localizeHref(`/blog/${row.slug}`)} class="hover:text-brand-ink font-medium">{row.title}</a>
  {:else}
    {compact(row.views)}
  {/if}
{/snippet}

{#snippet referrerCell(row: Referrer, key: string)}
  {#if key === "source"}
    <bdi>{row.domain}</bdi>
  {:else}
    {compact(row.count)}
  {/if}
{/snippet}

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_analytics_title()} />
    <PageTrail crumbs={[{ label: nav_admin_blog(), href: localizeHref("/admin/blog") }, { label: admin_analytics_title() }]} />
    <TabStrip
      driver="pressed"
      label={admin_analytics_range()}
      items={ranges}
      value={days}
      onvaluechange={(value: string) => setQuery({ days: value })}
    />
    {#if overviewQuery.error}
      <ErrorState
        size="section"
        title={admin_analytics_load_failed()}
        retry
        onRetry={() => void overviewQuery.refetch()}
      />
    {:else}
      <StatGrid columns={4}>
        <StatCard label={admin_analytics_total_views()} value={compact(overviewQuery.data?.totalViews)} />
        <StatCard label={admin_analytics_unique_visitors()} value={compact(overviewQuery.data?.uniqueVisitors)} />
        <StatCard
          label={admin_analytics_completion()}
          value={overviewQuery.data ? `${overviewQuery.data.avgCompletion}%` : "—"}
        />
        <StatCard label={admin_analytics_referrers()} value={compact(overviewQuery.data?.referrers.length)} />
      </StatGrid>
      <h2 class="text-lg font-semibold">{admin_analytics_top_posts()}</h2>
      <ListTable
        columns={[
          { key: "post", label: admin_comments_post() },
          { key: "views", label: admin_analytics_views(), end: true },
        ]}
        cell={postCell}
        rows={postRows}
        status={overviewQuery.status}
        emptyText={admin_analytics_no_views()}
      />
      {#if referrerRows.length > 0}
        <h2 class="text-lg font-semibold">{admin_analytics_referrers()}</h2>
        <ListTable
          columns={[
            { key: "source", label: admin_newsletter_source() },
            { key: "views", label: admin_analytics_views(), end: true },
          ]}
          cell={referrerCell}
          rows={referrerRows}
          emptyText={admin_analytics_no_views()}
        />
      {/if}
    {/if}
  </div>
</AppPage>
