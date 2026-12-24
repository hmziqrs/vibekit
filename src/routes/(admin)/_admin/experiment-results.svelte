<script lang="ts">
  import { admin_common_no } from "#lib/paraglide/messages/admin_common_no.js";
  import { admin_experiments_close } from "#lib/paraglide/messages/admin_experiments_close.js";
  import { admin_experiments_control } from "#lib/paraglide/messages/admin_experiments_control.js";
  import { admin_experiments_conversions } from "#lib/paraglide/messages/admin_experiments_conversions.js";
  import { admin_experiments_exposures } from "#lib/paraglide/messages/admin_experiments_exposures.js";
  import { admin_experiments_marginal } from "#lib/paraglide/messages/admin_experiments_marginal.js";
  import { admin_experiments_no_results } from "#lib/paraglide/messages/admin_experiments_no_results.js";
  import { admin_experiments_p_value } from "#lib/paraglide/messages/admin_experiments_p_value.js";
  import { admin_experiments_rate } from "#lib/paraglide/messages/admin_experiments_rate.js";
  import { admin_experiments_results_failed } from "#lib/paraglide/messages/admin_experiments_results_failed.js";
  import { admin_experiments_results_title } from "#lib/paraglide/messages/admin_experiments_results_title.js";
  import { admin_experiments_significance } from "#lib/paraglide/messages/admin_experiments_significance.js";
  import { admin_experiments_significant } from "#lib/paraglide/messages/admin_experiments_significant.js";
  import { admin_experiments_variant } from "#lib/paraglide/messages/admin_experiments_variant.js";
  import { admin_experiments_winner } from "#lib/paraglide/messages/admin_experiments_winner.js";
  import { admin_experiments_z_score } from "#lib/paraglide/messages/admin_experiments_z_score.js";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { createQuery } from "@tanstack/svelte-query";

  import { formatNumber } from "#lib/i18n.svelte.ts";
  import { getJson } from "#src/routes/(admin)/_admin/api.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";

  interface Result {
    conversions: number;
    conversionRate: number;
    exposureCount: number;
    isControl: boolean;
    isWinner: boolean;
    name: string;
    pValue: number | null;
    variantId: string;
    zScore: number | null;
  }

  let { experimentKey, onClose }: { experimentKey: string; onClose: () => void } = $props();

  const resultsQuery = createQuery(() => ({
    queryFn: async () => {
      const data = await getJson<{ results: Result[] }>(
        `/api/admin/experiments/${encodeURIComponent(experimentKey)}/results`,
        admin_experiments_results_failed(),
      );
      return data.results.map((result) => ({ ...result, id: result.variantId }));
    },
    queryKey: ["admin", "experiment-results", experimentKey],
  }));

  function fixed(value: number | null, digits: number): string {
    return value === null ? "—" : formatNumber(value, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  function significance(pValue: number | null): string {
    if (pValue !== null && pValue < 0.05) return admin_experiments_significant();
    if (pValue !== null && pValue < 0.1) return admin_experiments_marginal();
    return admin_common_no();
  }

  const columns = $derived([
    { key: "variant", label: admin_experiments_variant() },
    { key: "exposures", label: admin_experiments_exposures(), end: true },
    { key: "conversions", label: admin_experiments_conversions(), end: true },
    { key: "rate", label: admin_experiments_rate(), end: true },
    { key: "z", label: admin_experiments_z_score(), end: true },
    { key: "p", label: admin_experiments_p_value(), end: true },
    { key: "significant", label: admin_experiments_significance(), end: true },
  ]);
</script>

{#snippet cell(row: Result, key: string)}
  {#if key === "variant"}
    <span class="flex items-center gap-2">
      {row.name}
      {#if row.isControl}
        <Tag variant="outline">{admin_experiments_control()}</Tag>
      {/if}
      {#if row.isWinner}
        <Tag tone="brand">{admin_experiments_winner()}</Tag>
      {/if}
    </span>
  {:else if key === "exposures"}
    {formatNumber(row.exposureCount)}
  {:else if key === "conversions"}
    {formatNumber(row.conversions)}
  {:else if key === "rate"}
    {formatNumber(row.conversionRate, { style: "percent", minimumFractionDigits: 2 })}
  {:else if key === "z"}
    {fixed(row.zScore, 3)}
  {:else if key === "p"}
    {fixed(row.pValue, 4)}
  {:else}
    {significance(row.pValue)}
  {/if}
{/snippet}

<div class="flex items-center justify-between gap-3">
  <h2 class="text-lg font-semibold">{admin_experiments_results_title({ key: experimentKey })}</h2>
  <Button variant="ghost" size="sm" onclick={onClose}>{admin_experiments_close()}</Button>
</div>
<ListTable
  {columns}
  {cell}
  rows={resultsQuery.data ?? []}
  status={resultsQuery.status}
  errorTitle={admin_experiments_results_failed()}
  onRetry={() => resultsQuery.refetch()}
  emptyText={admin_experiments_no_results()}
/>
