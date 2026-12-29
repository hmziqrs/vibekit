<script lang="ts">
  import PageTrail from "#lib/app/page-trail.svelte";
  import { nav_admin_blog } from "#lib/paraglide/messages/nav_admin_blog.js";
  import { admin_common_actions } from "#lib/paraglide/messages/admin_common_actions.js";
  import { admin_common_delete } from "#lib/paraglide/messages/admin_common_delete.js";
  import { admin_common_name } from "#lib/paraglide/messages/admin_common_name.js";
  import { admin_common_pending } from "#lib/paraglide/messages/admin_common_pending.js";
  import { admin_common_status } from "#lib/paraglide/messages/admin_common_status.js";
  import { admin_newsletter_bounced } from "#lib/paraglide/messages/admin_newsletter_bounced.js";
  import { admin_newsletter_confirmed } from "#lib/paraglide/messages/admin_newsletter_confirmed.js";
  import { admin_newsletter_delete_body } from "#lib/paraglide/messages/admin_newsletter_delete_body.js";
  import { admin_newsletter_delete_failed } from "#lib/paraglide/messages/admin_newsletter_delete_failed.js";
  import { admin_newsletter_delete_title } from "#lib/paraglide/messages/admin_newsletter_delete_title.js";
  import { admin_newsletter_email } from "#lib/paraglide/messages/admin_newsletter_email.js";
  import { admin_newsletter_empty } from "#lib/paraglide/messages/admin_newsletter_empty.js";
  import { admin_newsletter_load_failed } from "#lib/paraglide/messages/admin_newsletter_load_failed.js";
  import { admin_newsletter_source } from "#lib/paraglide/messages/admin_newsletter_source.js";
  import { admin_newsletter_subscribed } from "#lib/paraglide/messages/admin_newsletter_subscribed.js";
  import { admin_newsletter_title } from "#lib/paraglide/messages/admin_newsletter_title.js";
  import { admin_newsletter_unsubscribed } from "#lib/paraglide/messages/admin_newsletter_unsubscribed.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import StatCard from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-card.svelte";
  import StatGrid from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-grid.svelte";
  import TablePagination from "@hmziqrs/brand-svelte/blocks/app/table/table-pagination.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { createQuery } from "@tanstack/svelte-query";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { confirmed, getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import { hrefWith, pageParam, param, setQuery } from "#src/routes/(admin)/_admin/query.ts";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";

  interface SubscriberRow {
    createdAt: string;
    email: string;
    id: string;
    name: string | null;
    source: string | null;
    status: string;
  }

  interface Stats {
    bounced: number;
    confirmed: number;
    pending: number;
    unsubscribed: number;
  }

  const PAGE_SIZE = 25;

  let deleteTarget = $state<SubscriberRow | null>(null);
  let showDelete = $state(false);

  const statusFilter = $derived(param("status", "confirmed"));
  const pageNum = $derived(pageParam());

  const subscribersQuery = createQuery(() => {
    const params = new URLSearchParams({ status: statusFilter, page: String(pageNum), limit: String(PAGE_SIZE) });
    return {
      queryFn: () =>
        getJson<{ subscribers: SubscriberRow[]; total: number }>(
          `/api/admin/newsletter/subscribers?${params}`,
          admin_newsletter_load_failed(),
        ),
      queryKey: ["admin", "newsletter", "subscribers", { page: pageNum, status: statusFilter }],
      retry: 1,
    };
  });

  const statsQuery = createQuery(() => ({
    queryFn: () => getJson<Stats>("/api/admin/newsletter/stats", admin_newsletter_load_failed()),
    queryKey: ["admin", "newsletter", "stats"],
    retry: 1,
  }));

  function deleteSubscriber() {
    return confirmed(async () => {
      await send(`/api/admin/newsletter/subscribers/${deleteTarget?.id}`, "DELETE", admin_newsletter_delete_failed());
      await Promise.all([subscribersQuery.refetch(), statsQuery.refetch()]);
    });
  }

  const columns = $derived([
    { key: "email", label: admin_newsletter_email() },
    { key: "name", label: admin_common_name() },
    { key: "status", label: admin_common_status() },
    { key: "source", label: admin_newsletter_source() },
    { key: "createdAt", label: admin_newsletter_subscribed() },
    { key: "actions", label: admin_common_actions(), end: true },
  ]);

  const stats = $derived([
    { status: "pending", label: admin_common_pending() },
    { status: "confirmed", label: admin_newsletter_confirmed() },
    { status: "unsubscribed", label: admin_newsletter_unsubscribed() },
    { status: "bounced", label: admin_newsletter_bounced() },
  ] as const);
</script>

<ConfirmAction
  bind:open={showDelete}
  title={admin_newsletter_delete_title()}
  description={admin_newsletter_delete_body()}
  confirmLabel={admin_common_delete()}
  onConfirm={deleteSubscriber}
/>

{#snippet cell(row: SubscriberRow, key: string)}
  {#if key === "email"}
    <span class="font-medium">{row.email}</span>
  {:else if key === "name"}
    <span class="text-muted-foreground">{row.name ?? "—"}</span>
  {:else if key === "status"}
    <StatusTag status={row.status} />
  {:else if key === "source"}
    <span class="text-muted-foreground">{row.source ?? "blog"}</span>
  {:else if key === "createdAt"}
    <span class="text-muted-foreground">
      {row.createdAt ? formatDate(row.createdAt, { day: "numeric", month: "short", year: "numeric" }) : "—"}
    </span>
  {:else}
    <Button
      variant="destructive"
      size="xs"
      onclick={() => {
        deleteTarget = row;
        showDelete = true;
      }}
    >
      {admin_common_delete()}
    </Button>
  {/if}
{/snippet}

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_newsletter_title()} />
    <PageTrail crumbs={[{ label: nav_admin_blog(), href: localizeHref("/admin/blog") }, { label: admin_newsletter_title() }]} />
    <StatGrid columns={4}>
      {#each stats as stat (stat.status)}
        <StatCard
          label={stat.label}
          value={String(statsQuery.data?.[stat.status] ?? 0)}
          href={hrefWith({ status: stat.status, page: "" })}
          aria-current={stat.status === statusFilter ? "true" : undefined}
          class={stat.status === statusFilter ? "border-brand bg-muted" : ""}
        />
      {/each}
    </StatGrid>
    <ListTable
      {columns}
      {cell}
      rows={subscribersQuery.data?.subscribers ?? []}
      status={subscribersQuery.status}
      errorTitle={admin_newsletter_load_failed()}
      onRetry={() => subscribersQuery.refetch()}
      emptyText={admin_newsletter_empty()}
    />
    {#if subscribersQuery.data && subscribersQuery.data.total > PAGE_SIZE}
      <TablePagination
        page={pageNum}
        pageSize={PAGE_SIZE}
        total={subscribersQuery.data.total}
        onPage={(next: number) => setQuery({ page: next })}
      />
    {/if}
  </div>
</AppPage>
