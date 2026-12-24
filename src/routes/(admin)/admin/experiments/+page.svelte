<script lang="ts">
  import { admin_common_actions } from "#lib/paraglide/messages/admin_common_actions.js";
  import { admin_common_cancel } from "#lib/paraglide/messages/admin_common_cancel.js";
  import { admin_common_created } from "#lib/paraglide/messages/admin_common_created.js";
  import { admin_common_delete } from "#lib/paraglide/messages/admin_common_delete.js";
  import { admin_common_status } from "#lib/paraglide/messages/admin_common_status.js";
  import { admin_experiments_complete } from "#lib/paraglide/messages/admin_experiments_complete.js";
  import { admin_experiments_delete_body } from "#lib/paraglide/messages/admin_experiments_delete_body.js";
  import { admin_experiments_delete_failed } from "#lib/paraglide/messages/admin_experiments_delete_failed.js";
  import { admin_experiments_delete_title } from "#lib/paraglide/messages/admin_experiments_delete_title.js";
  import { admin_experiments_empty } from "#lib/paraglide/messages/admin_experiments_empty.js";
  import { admin_experiments_experiment } from "#lib/paraglide/messages/admin_experiments_experiment.js";
  import { admin_experiments_load_failed } from "#lib/paraglide/messages/admin_experiments_load_failed.js";
  import { admin_experiments_metric } from "#lib/paraglide/messages/admin_experiments_metric.js";
  import { admin_experiments_new } from "#lib/paraglide/messages/admin_experiments_new.js";
  import { admin_experiments_pause } from "#lib/paraglide/messages/admin_experiments_pause.js";
  import { admin_experiments_results } from "#lib/paraglide/messages/admin_experiments_results.js";
  import { admin_experiments_resume } from "#lib/paraglide/messages/admin_experiments_resume.js";
  import { admin_experiments_start } from "#lib/paraglide/messages/admin_experiments_start.js";
  import { admin_experiments_status_failed } from "#lib/paraglide/messages/admin_experiments_status_failed.js";
  import { admin_experiments_subtitle } from "#lib/paraglide/messages/admin_experiments_subtitle.js";
  import { admin_experiments_title } from "#lib/paraglide/messages/admin_experiments_title.js";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { createQuery } from "@tanstack/svelte-query";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { attempt, confirmed, getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import ExperimentForm from "#src/routes/(admin)/_admin/experiment-form.svelte";
  import ExperimentResults from "#src/routes/(admin)/_admin/experiment-results.svelte";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import { param, setQuery } from "#src/routes/(admin)/_admin/query.ts";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";

  interface Experiment {
    id: string;
    key: string;
    name: string;
    status: string;
    targetMetric: string;
    createdAt: number | string;
  }

  let showCreate = $state(false);
  let deleteKey = $state("");
  let showDelete = $state(false);
  let error = $state("");
  const viewing = $derived(param("results"));

  const experimentsQuery = createQuery(() => ({
    queryFn: async () => {
      const data = await getJson<{ experiments: Omit<Experiment, "id">[] }>(
        "/api/admin/experiments",
        admin_experiments_load_failed(),
      );
      return data.experiments.map((experiment): Experiment => ({ ...experiment, id: experiment.key }));
    },
    queryKey: ["admin", "experiments"],
  }));

  const experimentUrl = (key: string) => `/api/admin/experiments/${encodeURIComponent(key)}`;

  async function setStatus(key: string, status: string) {
    error = await attempt(async () => {
      await send(experimentUrl(key), "PATCH", admin_experiments_status_failed(), { status });
      await experimentsQuery.refetch();
    });
  }

  function remove() {
    return confirmed(async () => {
      await send(experimentUrl(deleteKey), "DELETE", admin_experiments_delete_failed());
      await experimentsQuery.refetch();
    });
  }

  function transitions(status: string): { status: string; label: string }[] {
    if (status === "draft") return [{ status: "running", label: admin_experiments_start() }];
    if (status === "paused") return [{ status: "running", label: admin_experiments_resume() }];
    if (status !== "running") return [];
    return [
      { status: "paused", label: admin_experiments_pause() },
      { status: "completed", label: admin_experiments_complete() },
    ];
  }

  const columns = $derived([
    { key: "experiment", label: admin_experiments_experiment() },
    { key: "status", label: admin_common_status() },
    { key: "metric", label: admin_experiments_metric() },
    { key: "created", label: admin_common_created() },
    { key: "actions", label: admin_common_actions(), end: true },
  ]);
</script>

<ConfirmAction
  bind:open={showDelete}
  title={admin_experiments_delete_title()}
  description={admin_experiments_delete_body()}
  confirmLabel={admin_common_delete()}
  onConfirm={remove}
/>

{#snippet cell(row: Experiment, column: string)}
  {#if column === "experiment"}
    <p class="font-medium">{row.name}</p>
    <code dir="ltr" class="text-muted-foreground text-xs">{row.key}</code>
  {:else if column === "status"}
    <StatusTag status={row.status} />
  {:else if column === "metric"}
    {row.targetMetric}
  {:else if column === "created"}
    <span class="text-muted-foreground">{formatDate(row.createdAt)}</span>
  {:else}
    <div class="flex justify-end gap-2">
      {#each transitions(row.status) as next (next.label)}
        <Button size="xs" variant="outline" onclick={() => setStatus(row.key, next.status)}>{next.label}</Button>
      {/each}
      <Button size="xs" variant="outline" onclick={() => setQuery({ results: row.key })}>
        {admin_experiments_results()}
      </Button>
      <Button
        size="xs"
        variant="destructive"
        onclick={() => {
          deleteKey = row.key;
          showDelete = true;
        }}
      >
        {admin_common_delete()}
      </Button>
    </div>
  {/if}
{/snippet}

{#snippet headerActions()}
  <Button onclick={() => (showCreate = !showCreate)}>
    {showCreate ? admin_common_cancel() : admin_experiments_new()}
  </Button>
{/snippet}

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_experiments_title()} description={admin_experiments_subtitle()} actions={headerActions} />
    {#if error}
      <Notice tone="destructive" title={error} />
    {/if}
    {#if viewing}
      <ExperimentResults experimentKey={viewing} onClose={() => setQuery({ results: "" })} />
    {/if}
    {#if showCreate}
      <ExperimentForm
        onCreated={() => {
          showCreate = false;
          void experimentsQuery.refetch();
        }}
      />
    {/if}
    <ListTable
      {columns}
      {cell}
      rows={experimentsQuery.data ?? []}
      status={experimentsQuery.status}
      errorTitle={admin_experiments_load_failed()}
      onRetry={() => experimentsQuery.refetch()}
      emptyText={admin_experiments_empty()}
    />
  </div>
</AppPage>
