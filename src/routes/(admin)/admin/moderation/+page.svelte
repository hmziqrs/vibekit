<script lang="ts">
  import { admin_comments_spam } from "#lib/paraglide/messages/admin_comments_spam.js";
  import { admin_common_actions } from "#lib/paraglide/messages/admin_common_actions.js";
  import { admin_common_all } from "#lib/paraglide/messages/admin_common_all.js";
  import { admin_common_cancel } from "#lib/paraglide/messages/admin_common_cancel.js";
  import { admin_common_confirm } from "#lib/paraglide/messages/admin_common_confirm.js";
  import { admin_common_pending } from "#lib/paraglide/messages/admin_common_pending.js";
  import { admin_common_saving } from "#lib/paraglide/messages/admin_common_saving.js";
  import { admin_common_status } from "#lib/paraglide/messages/admin_common_status.js";
  import { admin_reports_all_types } from "#lib/paraglide/messages/admin_reports_all_types.js";
  import { admin_reports_anonymous } from "#lib/paraglide/messages/admin_reports_anonymous.js";
  import { admin_reports_blog_post } from "#lib/paraglide/messages/admin_reports_blog_post.js";
  import { admin_reports_by } from "#lib/paraglide/messages/admin_reports_by.js";
  import { admin_reports_contact } from "#lib/paraglide/messages/admin_reports_contact.js";
  import { admin_reports_date } from "#lib/paraglide/messages/admin_reports_date.js";
  import { admin_reports_dismiss } from "#lib/paraglide/messages/admin_reports_dismiss.js";
  import { admin_reports_dismiss_body } from "#lib/paraglide/messages/admin_reports_dismiss_body.js";
  import { admin_reports_dismiss_title } from "#lib/paraglide/messages/admin_reports_dismiss_title.js";
  import { admin_reports_dismissed } from "#lib/paraglide/messages/admin_reports_dismissed.js";
  import { admin_reports_empty } from "#lib/paraglide/messages/admin_reports_empty.js";
  import { admin_reports_harassment } from "#lib/paraglide/messages/admin_reports_harassment.js";
  import { admin_reports_id } from "#lib/paraglide/messages/admin_reports_id.js";
  import { admin_reports_inappropriate } from "#lib/paraglide/messages/admin_reports_inappropriate.js";
  import { admin_reports_item } from "#lib/paraglide/messages/admin_reports_item.js";
  import { admin_reports_load_failed } from "#lib/paraglide/messages/admin_reports_load_failed.js";
  import { admin_reports_misinformation } from "#lib/paraglide/messages/admin_reports_misinformation.js";
  import { admin_reports_note } from "#lib/paraglide/messages/admin_reports_note.js";
  import { admin_reports_note_label } from "#lib/paraglide/messages/admin_reports_note_label.js";
  import { admin_reports_note_placeholder } from "#lib/paraglide/messages/admin_reports_note_placeholder.js";
  import { admin_reports_organization } from "#lib/paraglide/messages/admin_reports_organization.js";
  import { admin_reports_other } from "#lib/paraglide/messages/admin_reports_other.js";
  import { admin_reports_reason } from "#lib/paraglide/messages/admin_reports_reason.js";
  import { admin_reports_report } from "#lib/paraglide/messages/admin_reports_report.js";
  import { admin_reports_reporter } from "#lib/paraglide/messages/admin_reports_reporter.js";
  import { admin_reports_resolve } from "#lib/paraglide/messages/admin_reports_resolve.js";
  import { admin_reports_resolve_body } from "#lib/paraglide/messages/admin_reports_resolve_body.js";
  import { admin_reports_resolve_failed } from "#lib/paraglide/messages/admin_reports_resolve_failed.js";
  import { admin_reports_resolve_title } from "#lib/paraglide/messages/admin_reports_resolve_title.js";
  import { admin_reports_resolved } from "#lib/paraglide/messages/admin_reports_resolved.js";
  import { admin_reports_row_actions } from "#lib/paraglide/messages/admin_reports_row_actions.js";
  import { admin_reports_subtitle } from "#lib/paraglide/messages/admin_reports_subtitle.js";
  import { admin_reports_team } from "#lib/paraglide/messages/admin_reports_team.js";
  import { admin_reports_title } from "#lib/paraglide/messages/admin_reports_title.js";
  import { admin_reports_total } from "#lib/paraglide/messages/admin_reports_total.js";
  import { admin_reports_type } from "#lib/paraglide/messages/admin_reports_type.js";
  import { admin_reports_type_filter } from "#lib/paraglide/messages/admin_reports_type_filter.js";
  import { admin_users_column_user } from "#lib/paraglide/messages/admin_users_column_user.js";
  import StatCard from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-card.svelte";
  import StatGrid from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-grid.svelte";
  import RowActions from "@hmziqrs/brand-svelte/blocks/app/table/row-actions.svelte";
  import TablePagination from "@hmziqrs/brand-svelte/blocks/app/table/table-pagination.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import TabStrip from "@hmziqrs/brand-svelte/components/tab-strip.svelte";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Dialog from "@hmziqrs/brand-svelte/ui/dialog";
  import { createQuery } from "@tanstack/svelte-query";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { attempt, getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import { pageParam, param, setQuery } from "#src/routes/(admin)/_admin/query.ts";
  import SelectField from "#src/routes/(admin)/_admin/select-field.svelte";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";
  import TextField from "#src/routes/(admin)/_admin/text-field.svelte";

  interface ReportRow {
    id: string;
    entityType: string;
    entityId: string;
    reason: string;
    description: string | null;
    status: string;
    reporterName: string | null;
    reporterEmail: string | null;
    resolutionNote: string | null;
    resolverName: string | null;
    createdAt: string;
  }

  interface Stats {
    dismissed: number;
    pending: number;
    resolved: number;
    total: number;
  }

  const PAGE_SIZE = 20;

  let resolveTarget = $state<ReportRow | null>(null);
  let resolveStatus = $state<"resolved" | "dismissed">("resolved");
  let note = $state("");
  let resolving = $state(false);
  let mutationError = $state("");

  const statusFilter = $derived(param("status", "pending"));
  const entityType = $derived(param("entityType"));
  const pageNum = $derived(pageParam());

  const reportsQuery = createQuery(() => {
    const params = new URLSearchParams({ page: String(pageNum), limit: String(PAGE_SIZE) });
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (entityType) params.set("entityType", entityType);
    return {
      queryFn: () =>
        getJson<{ reports: ReportRow[]; total: number }>(`/api/admin/reports?${params}`, admin_reports_load_failed()),
      queryKey: ["admin", "reports", { entityType, page: pageNum, status: statusFilter }],
      retry: 1,
    };
  });

  const statsQuery = createQuery(() => ({
    queryFn: () => getJson<Stats>("/api/admin/reports/stats", admin_reports_load_failed()),
    queryKey: ["admin", "reports", "stats"],
    refetchInterval: 30_000,
    retry: 1,
  }));

  const reasonLabels: Record<string, () => string> = {
    harassment: admin_reports_harassment,
    inappropriate: admin_reports_inappropriate,
    misinformation: admin_reports_misinformation,
    other: admin_reports_other,
    spam: admin_comments_spam,
  };

  const entityLabels: Record<string, () => string> = {
    blogPost: admin_reports_blog_post,
    contactSubmission: admin_reports_contact,
    item: admin_reports_item,
    organization: admin_reports_organization,
    team: admin_reports_team,
    user: admin_users_column_user,
  };

  const reason = (value: string) => reasonLabels[value]?.() ?? value;
  const entity = (value: string) => entityLabels[value]?.() ?? value;

  function openResolve(report: ReportRow, status: "resolved" | "dismissed") {
    resolveTarget = report;
    resolveStatus = status;
    note = "";
    mutationError = "";
  }

  async function resolve() {
    if (!resolveTarget) return;
    const { id } = resolveTarget;
    resolving = true;
    mutationError = await attempt(async () => {
      await send(`/api/admin/reports/${id}`, "PATCH", admin_reports_resolve_failed(), {
        resolutionNote: note,
        status: resolveStatus,
      });
      resolveTarget = null;
      await Promise.all([reportsQuery.refetch(), statsQuery.refetch()]);
    });
    resolving = false;
  }

  const tabs = $derived([
    { value: "pending", label: admin_common_pending() },
    { value: "resolved", label: admin_reports_resolved() },
    { value: "dismissed", label: admin_reports_dismissed() },
    { value: "all", label: admin_common_all() },
  ]);

  const typeOptions = $derived([
    { value: "", label: admin_reports_all_types() },
    ...Object.entries(entityLabels).map(([value, label]) => ({ value, label: label() })),
  ]);

  const columns = $derived([
    { key: "report", label: admin_reports_report() },
    { key: "type", label: admin_reports_type() },
    { key: "reason", label: admin_reports_reason() },
    { key: "status", label: admin_common_status() },
    { key: "reporter", label: admin_reports_reporter() },
    { key: "date", label: admin_reports_date() },
    { key: "actions", label: admin_common_actions(), end: true },
  ]);
</script>

{#snippet cell(report: ReportRow, key: string)}
  {#if key === "report"}
    <div class="max-w-48">
      <p class="text-muted-foreground truncate text-xs" title={report.entityId}>
        {admin_reports_id({ id: report.entityId.slice(0, 8) })}
      </p>
      {#if report.description}
        <p class="truncate" title={report.description}>{report.description}</p>
      {/if}
      {#if report.resolutionNote}
        <p class="text-muted-foreground truncate text-xs" title={report.resolutionNote}>
          {admin_reports_note({ note: report.resolutionNote })}
        </p>
      {/if}
    </div>
  {:else if key === "type"}
    <Tag variant="outline">{entity(report.entityType)}</Tag>
  {:else if key === "reason"}
    {reason(report.reason)}
  {:else if key === "status"}
    <StatusTag status={report.status} />
  {:else if key === "reporter"}
    <p>{report.reporterName || admin_reports_anonymous()}</p>
    {#if report.reporterEmail}
      <p class="text-muted-foreground text-xs">{report.reporterEmail}</p>
    {/if}
  {:else if key === "date"}
    <span class="text-muted-foreground">{formatDate(report.createdAt)}</span>
  {:else if report.status === "pending" || report.status === "reviewing"}
    <RowActions
      label={admin_reports_row_actions()}
      items={[
        { label: admin_reports_resolve(), onSelect: () => openResolve(report, "resolved") },
        { label: admin_reports_dismiss(), onSelect: () => openResolve(report, "dismissed") },
      ]}
    />
  {:else if report.resolverName}
    <span class="text-muted-foreground text-xs">{admin_reports_by({ name: report.resolverName })}</span>
  {/if}
{/snippet}

<Dialog.Root open={resolveTarget !== null} onOpenChange={(open) => !open && (resolveTarget = null)}>
  <Dialog.Content>
    {#if resolveTarget}
      <Dialog.Header>
        <Dialog.Title>
          {resolveStatus === "resolved" ? admin_reports_resolve_title() : admin_reports_dismiss_title()}
        </Dialog.Title>
        <Dialog.Description>
          {resolveStatus === "resolved" ? admin_reports_resolve_body() : admin_reports_dismiss_body()}
        </Dialog.Description>
      </Dialog.Header>
      <p class="text-muted-foreground text-sm">{entity(resolveTarget.entityType)} · {reason(resolveTarget.reason)}</p>
      {#if resolveTarget.description}
        <p class="text-sm">{resolveTarget.description}</p>
      {/if}
      <TextField
        label={admin_reports_note_label()}
        placeholder={admin_reports_note_placeholder()}
        multiline
        maxlength={500}
        bind:value={note}
      />
      {#if mutationError}
        <Notice tone="destructive" title={mutationError} />
      {/if}
      <Dialog.Footer>
        <Button variant="outline" onclick={() => (resolveTarget = null)}>{admin_common_cancel()}</Button>
        <Button disabled={resolving || !note.trim()} onclick={resolve}>
          {resolving ? admin_common_saving() : admin_common_confirm()}
        </Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_reports_title()} description={admin_reports_subtitle()} />
    {#if statsQuery.data}
      <StatGrid columns={4}>
        <StatCard label={admin_common_pending()} value={String(statsQuery.data.pending)} />
        <StatCard label={admin_reports_dismissed()} value={String(statsQuery.data.dismissed)} />
        <StatCard label={admin_reports_resolved()} value={String(statsQuery.data.resolved)} />
        <StatCard label={admin_reports_total()} value={String(statsQuery.data.total)} />
      </StatGrid>
    {/if}
    <div class="flex flex-wrap items-center justify-between gap-3">
      <SelectField
        label={admin_reports_type_filter()}
        hideLabel
        value={entityType}
        options={typeOptions}
        onChange={(value) => setQuery({ entityType: value, page: "" })}
      />
      <TabStrip
        driver="pressed"
        label={admin_common_status()}
        items={tabs}
        value={statusFilter}
        onvaluechange={(value: string) => setQuery({ status: value, page: "" })}
      />
    </div>
    <ListTable
      {columns}
      {cell}
      rows={reportsQuery.data?.reports ?? []}
      status={reportsQuery.status}
      errorTitle={admin_reports_load_failed()}
      onRetry={() => reportsQuery.refetch()}
      emptyText={admin_reports_empty()}
    />
    {#if reportsQuery.data && reportsQuery.data.total > PAGE_SIZE}
      <TablePagination
        page={pageNum}
        pageSize={PAGE_SIZE}
        total={reportsQuery.data.total}
        onPage={(next: number) => setQuery({ page: next })}
      />
    {/if}
  </div>
</AppPage>
