<script lang="ts">
  import PageTrail from "#lib/app/page-trail.svelte";
  import { nav_admin_blog } from "#lib/paraglide/messages/nav_admin_blog.js";
  import { admin_comments_approve } from "#lib/paraglide/messages/admin_comments_approve.js";
  import { admin_comments_approved } from "#lib/paraglide/messages/admin_comments_approved.js";
  import { admin_comments_author } from "#lib/paraglide/messages/admin_comments_author.js";
  import { admin_comments_content } from "#lib/paraglide/messages/admin_comments_content.js";
  import { admin_comments_delete_body } from "#lib/paraglide/messages/admin_comments_delete_body.js";
  import { admin_comments_delete_failed } from "#lib/paraglide/messages/admin_comments_delete_failed.js";
  import { admin_comments_delete_title } from "#lib/paraglide/messages/admin_comments_delete_title.js";
  import { admin_comments_empty } from "#lib/paraglide/messages/admin_comments_empty.js";
  import { admin_comments_load_failed } from "#lib/paraglide/messages/admin_comments_load_failed.js";
  import { admin_comments_moderate_failed } from "#lib/paraglide/messages/admin_comments_moderate_failed.js";
  import { admin_comments_post } from "#lib/paraglide/messages/admin_comments_post.js";
  import { admin_comments_reject } from "#lib/paraglide/messages/admin_comments_reject.js";
  import { admin_comments_rejected } from "#lib/paraglide/messages/admin_comments_rejected.js";
  import { admin_comments_spam } from "#lib/paraglide/messages/admin_comments_spam.js";
  import { admin_comments_spam_column } from "#lib/paraglide/messages/admin_comments_spam_column.js";
  import { admin_comments_title } from "#lib/paraglide/messages/admin_comments_title.js";
  import { admin_common_actions } from "#lib/paraglide/messages/admin_common_actions.js";
  import { admin_common_delete } from "#lib/paraglide/messages/admin_common_delete.js";
  import { admin_common_pending } from "#lib/paraglide/messages/admin_common_pending.js";
  import { admin_common_status } from "#lib/paraglide/messages/admin_common_status.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import BulkActionBar from "@hmziqrs/brand-svelte/blocks/app/collection/bulk-action-bar.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import StatCard from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-card.svelte";
  import StatGrid from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-grid.svelte";
  import TablePagination from "@hmziqrs/brand-svelte/blocks/app/table/table-pagination.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { createQuery } from "@tanstack/svelte-query";

  import { attempt, confirmed, getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import { hrefWith, pageParam, param, setQuery, sortParam, toggleSort } from "#src/routes/(admin)/_admin/query.ts";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";

  interface CommentRow {
    authorEmail: string;
    authorName: string;
    content: string;
    id: string;
    postId: string;
    postTitle: string | null;
    spamScore: number | null;
    status: string;
  }

  interface Stats {
    approved: number;
    pending: number;
    rejected: number;
    spam: number;
  }

  const PAGE_SIZE = 25;

  let selected = $state(new Set<string>());
  let deleteTarget = $state<CommentRow | null>(null);
  let showDelete = $state(false);
  let mutationError = $state("");

  const statusFilter = $derived(param("status", "pending"));
  const pageNum = $derived(pageParam());
  const sort = $derived(sortParam("createdAt:desc"));

  const commentsQuery = createQuery(() => {
    const params = new URLSearchParams({
      status: statusFilter,
      page: String(pageNum),
      limit: String(PAGE_SIZE),
      sortBy: sort.key,
      sortDir: sort.dir,
    });
    return {
      queryFn: () =>
        getJson<{ comments: CommentRow[]; total: number }>(`/api/admin/comments?${params}`, admin_comments_load_failed()),
      queryKey: ["admin", "comments", { page: pageNum, sortBy: sort.key, sortDir: sort.dir, status: statusFilter }],
      retry: 1,
    };
  });

  const statsQuery = createQuery(() => ({
    queryFn: () => getJson<Stats>("/api/admin/comments/stats", admin_comments_load_failed()),
    queryKey: ["admin", "comments", "stats"],
    retry: 1,
  }));

  async function refresh() {
    await Promise.all([commentsQuery.refetch(), statsQuery.refetch()]);
  }

  function moderateRequest(id: string, status: string) {
    return send(`/api/admin/comments/${id}/moderate`, "PATCH", admin_comments_moderate_failed(), { status });
  }

  async function moderate(ids: string[], status: string) {
    mutationError = await attempt(async () => {
      await Promise.all(ids.map((id) => moderateRequest(id, status)));
      selected = new Set();
    });
    await refresh();
  }

  function deleteComment() {
    return confirmed(async () => {
      await send(`/api/admin/comments/${deleteTarget?.id}`, "DELETE", admin_comments_delete_failed());
      await refresh();
    });
  }

  function truncate(text: string, max = 80): string {
    return text.length > max ? `${text.slice(0, max)}…` : text;
  }

  const columns = $derived([
    { key: "authorName", label: admin_comments_author(), sortable: true },
    { key: "content", label: admin_comments_content() },
    { key: "postTitle", label: admin_comments_post() },
    { key: "status", label: admin_common_status(), sortable: true },
    { key: "spamScore", label: admin_comments_spam_column() },
    { key: "actions", label: admin_common_actions(), end: true },
  ]);

  const stats = $derived([
    { status: "pending", label: admin_common_pending() },
    { status: "spam", label: admin_comments_spam() },
    { status: "approved", label: admin_comments_approved() },
    { status: "rejected", label: admin_comments_rejected() },
  ] as const);
</script>

<ConfirmAction
  bind:open={showDelete}
  title={admin_comments_delete_title()}
  description={admin_comments_delete_body()}
  confirmLabel={admin_common_delete()}
  onConfirm={deleteComment}
/>

{#snippet cell(row: CommentRow, key: string)}
  {#if key === "authorName"}
    <p class="font-medium">{row.authorName}</p>
    <p class="text-muted-foreground text-xs">{row.authorEmail}</p>
  {:else if key === "content"}
    <span class="text-muted-foreground line-clamp-2 max-w-96 whitespace-normal">{truncate(row.content)}</span>
  {:else if key === "postTitle"}
    {#if row.postTitle}
      <a href={localizeHref(`/admin/blog/${row.postId}/edit`)} class="text-muted-foreground hover:text-brand-ink hover:underline">
        {truncate(row.postTitle, 30)}
      </a>
    {:else}
      <span class="text-muted-foreground">—</span>
    {/if}
  {:else if key === "status"}
    <StatusTag status={row.status} />
  {:else if key === "spamScore"}
    <span class="text-muted-foreground">{row.spamScore ?? 0}</span>
  {:else}
    <div class="flex justify-end gap-2">
      {#if row.status !== "approved"}
        <Button variant="outline" size="xs" onclick={() => moderate([row.id], "approved")}>{admin_comments_approve()}</Button>
      {/if}
      {#if row.status !== "rejected"}
        <Button variant="outline" size="xs" onclick={() => moderate([row.id], "rejected")}>{admin_comments_reject()}</Button>
      {/if}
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
    </div>
  {/if}
{/snippet}

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_comments_title()} />
    <PageTrail crumbs={[{ label: nav_admin_blog(), href: localizeHref("/admin/blog") }, { label: admin_comments_title() }]} />
    {#if mutationError}
      <Notice tone="destructive" title={mutationError} />
    {/if}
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
    {#if selected.size > 0}
      <BulkActionBar count={selected.size} onClear={() => (selected = new Set())}>
        {#snippet actions()}
          <Button variant="outline" size="sm" onclick={() => moderate([...selected], "approved")}>
            {admin_comments_approve()}
          </Button>
          <Button variant="destructive" size="sm" onclick={() => moderate([...selected], "rejected")}>
            {admin_comments_reject()}
          </Button>
        {/snippet}
      </BulkActionBar>
    {/if}
    <ListTable
      {columns}
      {cell}
      {sort}
      {selected}
      onSelected={(next) => (selected = next)}
      onSort={(key) => toggleSort(key, sort)}
      rows={commentsQuery.data?.comments ?? []}
      status={commentsQuery.status}
      errorTitle={admin_comments_load_failed()}
      onRetry={() => commentsQuery.refetch()}
      emptyText={admin_comments_empty()}
    />
    {#if commentsQuery.data && commentsQuery.data.total > PAGE_SIZE}
      <TablePagination
        page={pageNum}
        pageSize={PAGE_SIZE}
        total={commentsQuery.data.total}
        onPage={(next: number) => setQuery({ page: next })}
      />
    {/if}
  </div>
</AppPage>
