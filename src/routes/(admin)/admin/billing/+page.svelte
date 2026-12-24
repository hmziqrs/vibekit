<script lang="ts">
  import { admin_billing_name_example } from "#lib/paraglide/messages/admin_billing_name_example.js";
  import { admin_billing_active } from "#lib/paraglide/messages/admin_billing_active.js";
  import { admin_billing_active_subscriptions } from "#lib/paraglide/messages/admin_billing_active_subscriptions.js";
  import { admin_billing_create_failed } from "#lib/paraglide/messages/admin_billing_create_failed.js";
  import { admin_billing_create_plan } from "#lib/paraglide/messages/admin_billing_create_plan.js";
  import { admin_billing_delete_body } from "#lib/paraglide/messages/admin_billing_delete_body.js";
  import { admin_billing_delete_failed } from "#lib/paraglide/messages/admin_billing_delete_failed.js";
  import { admin_billing_delete_title } from "#lib/paraglide/messages/admin_billing_delete_title.js";
  import { admin_billing_distribution } from "#lib/paraglide/messages/admin_billing_distribution.js";
  import { admin_billing_free } from "#lib/paraglide/messages/admin_billing_free.js";
  import { admin_billing_inactive } from "#lib/paraglide/messages/admin_billing_inactive.js";
  import { admin_billing_interval } from "#lib/paraglide/messages/admin_billing_interval.js";
  import { admin_billing_month } from "#lib/paraglide/messages/admin_billing_month.js";
  import { admin_billing_monthly } from "#lib/paraglide/messages/admin_billing_monthly.js";
  import { admin_billing_new_plan } from "#lib/paraglide/messages/admin_billing_new_plan.js";
  import { admin_billing_no_plans } from "#lib/paraglide/messages/admin_billing_no_plans.js";
  import { admin_billing_overview_failed } from "#lib/paraglide/messages/admin_billing_overview_failed.js";
  import { admin_billing_plan } from "#lib/paraglide/messages/admin_billing_plan.js";
  import { admin_billing_plans } from "#lib/paraglide/messages/admin_billing_plans.js";
  import { admin_billing_plans_failed } from "#lib/paraglide/messages/admin_billing_plans_failed.js";
  import { admin_billing_price } from "#lib/paraglide/messages/admin_billing_price.js";
  import { admin_billing_price_field } from "#lib/paraglide/messages/admin_billing_price_field.js";
  import { admin_billing_title } from "#lib/paraglide/messages/admin_billing_title.js";
  import { admin_billing_toggle_failed } from "#lib/paraglide/messages/admin_billing_toggle_failed.js";
  import { admin_billing_total_subscriptions } from "#lib/paraglide/messages/admin_billing_total_subscriptions.js";
  import { admin_billing_trial } from "#lib/paraglide/messages/admin_billing_trial.js";
  import { admin_billing_year } from "#lib/paraglide/messages/admin_billing_year.js";
  import { admin_billing_yearly } from "#lib/paraglide/messages/admin_billing_yearly.js";
  import { admin_common_actions } from "#lib/paraglide/messages/admin_common_actions.js";
  import { admin_common_cancel } from "#lib/paraglide/messages/admin_common_cancel.js";
  import { admin_common_deactivate } from "#lib/paraglide/messages/admin_common_deactivate.js";
  import { admin_common_delete } from "#lib/paraglide/messages/admin_common_delete.js";
  import { admin_common_name } from "#lib/paraglide/messages/admin_common_name.js";
  import { admin_common_slug } from "#lib/paraglide/messages/admin_common_slug.js";
  import { admin_common_status } from "#lib/paraglide/messages/admin_common_status.js";
  import { admin_users_activate } from "#lib/paraglide/messages/admin_users_activate.js";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import StatCard from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-card.svelte";
  import StatGrid from "@hmziqrs/brand-svelte/blocks/app/metrics/stat-grid.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Card from "@hmziqrs/brand-svelte/ui/card";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

  import { formatNumber } from "#lib/i18n.svelte.ts";
  import { attempt, confirmed, getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import SelectField from "#src/routes/(admin)/_admin/select-field.svelte";
  import StatusTag from "#src/routes/(admin)/_admin/status-tag.svelte";
  import TextField from "#src/routes/(admin)/_admin/text-field.svelte";

  interface Plan {
    currency: string;
    id: string;
    interval: "month" | "year";
    isActive: boolean;
    name: string;
    priceInCents: number;
    slug: string;
    trialDays: number;
  }

  interface Overview {
    activeSubscriptions: number;
    planDistribution: { count: number; planName: string }[];
    totalSubscriptions: number;
  }

  const SLUG_EXAMPLE = "pro";

  let showCreate = $state(false);
  let name = $state("");
  let slug = $state("");
  let price = $state("");
  let interval = $state("month");
  let mutationError = $state("");
  let deleteTarget = $state<Plan | null>(null);
  let showDelete = $state(false);

  const queryClient = useQueryClient();

  const overviewQuery = createQuery(() => ({
    queryFn: () => getJson<Overview>("/api/admin/billing/overview", admin_billing_overview_failed()),
    queryKey: ["admin", "billing", "overview"],
  }));

  const plansQuery = createQuery(() => ({
    queryFn: async () => (await getJson<{ plans: Plan[] }>("/api/admin/billing/plans", admin_billing_plans_failed())).plans,
    queryKey: ["admin", "billing", "plans"],
  }));

  function reload() {
    return queryClient.invalidateQueries({ queryKey: ["admin", "billing"] });
  }

  async function togglePlan(plan: Plan) {
    mutationError = await attempt(async () => {
      await send(`/api/admin/billing/plans/${plan.id}`, "PATCH", admin_billing_toggle_failed(), {
        isActive: !plan.isActive,
      });
      await reload();
    });
  }

  function deletePlan() {
    return confirmed(async () => {
      await send(`/api/admin/billing/plans/${deleteTarget?.id}`, "DELETE", admin_billing_delete_failed());
      await reload();
    });
  }

  async function createPlan(event: SubmitEvent) {
    event.preventDefault();
    if (!name.trim() || !slug.trim() || price === "") return;
    mutationError = await attempt(async () => {
      await send("/api/admin/billing/plans", "POST", admin_billing_create_failed(), {
        interval,
        name: name.trim(),
        priceInCents: Math.round(Number(price) * 100),
        slug: slug.trim(),
      });
      name = "";
      slug = "";
      price = "";
      showCreate = false;
      await reload();
    });
  }

  function formatPrice(plan: Plan): string {
    if (plan.priceInCents === 0) return admin_billing_free();
    return formatNumber(plan.priceInCents / 100, { style: "currency", currency: plan.currency });
  }

  const intervals = $derived([
    { value: "month", label: admin_billing_monthly() },
    { value: "year", label: admin_billing_yearly() },
  ]);

  const columns = $derived([
    { key: "plan", label: admin_billing_plan() },
    { key: "price", label: admin_billing_price() },
    { key: "status", label: admin_common_status() },
    { key: "actions", label: admin_common_actions(), end: true },
  ]);
</script>

<ConfirmAction
  bind:open={showDelete}
  title={admin_billing_delete_title()}
  description={admin_billing_delete_body()}
  confirmLabel={admin_common_delete()}
  onConfirm={deletePlan}
/>

{#snippet cell(plan: Plan, key: string)}
  {#if key === "plan"}
    <p class="font-medium">{plan.name}</p>
    <p class="text-muted-foreground text-xs">{plan.slug}</p>
  {:else if key === "price"}
    <span>{formatPrice(plan)} / {plan.interval === "month" ? admin_billing_month() : admin_billing_year()}</span>
    {#if plan.trialDays > 0}
      <p class="text-muted-foreground text-xs">{admin_billing_trial({ days: plan.trialDays })}</p>
    {/if}
  {:else if key === "status"}
    <StatusTag
      status={plan.isActive ? "active" : "suspended"}
      label={plan.isActive ? admin_billing_active() : admin_billing_inactive()}
    />
  {:else}
    <div class="flex justify-end gap-2">
      <Button variant="outline" size="xs" onclick={() => togglePlan(plan)}>
        {plan.isActive ? admin_common_deactivate() : admin_users_activate()}
      </Button>
      <Button
        variant="destructive"
        size="xs"
        onclick={() => {
          deleteTarget = plan;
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
    {showCreate ? admin_common_cancel() : admin_billing_create_plan()}
  </Button>
{/snippet}

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={admin_billing_title()} actions={headerActions} />
    {#if mutationError}
      <Notice tone="destructive" title={mutationError} />
    {/if}
    {#if overviewQuery.error}
      <ErrorState
        size="section"
        title={admin_billing_overview_failed()}
        retry
        onRetry={() => void overviewQuery.refetch()}
      />
    {:else}
      <StatGrid columns={3}>
        <StatCard
          label={admin_billing_active_subscriptions()}
          value={String(overviewQuery.data?.activeSubscriptions ?? 0)}
        />
        <StatCard
          label={admin_billing_total_subscriptions()}
          value={String(overviewQuery.data?.totalSubscriptions ?? 0)}
        />
        <StatCard label={admin_billing_plans()} value={String(plansQuery.data?.length ?? 0)} />
      </StatGrid>
    {/if}
    {#if overviewQuery.data?.planDistribution.length}
      <Card.Root>
        <Card.Header>
          <Card.Title>{admin_billing_distribution()}</Card.Title>
        </Card.Header>
        <Card.Content>
          <ul class="flex flex-col gap-2 text-sm">
            {#each overviewQuery.data.planDistribution as dist (dist.planName)}
              <li class="flex justify-between">
                <span class="text-muted-foreground">{dist.planName}</span>
                <span class="font-medium">{dist.count}</span>
              </li>
            {/each}
          </ul>
        </Card.Content>
      </Card.Root>
    {/if}
    {#if showCreate}
      <Card.Root>
        <Card.Header>
          <Card.Title>
            <h2>{admin_billing_new_plan()}</h2>
          </Card.Title>
        </Card.Header>
        <Card.Content>
          <form onsubmit={createPlan} class="grid gap-4 sm:grid-cols-2">
            <TextField id="plan-name" label={admin_common_name()} placeholder={admin_billing_name_example()} bind:value={name} />
            <TextField id="plan-slug" label={admin_common_slug()} placeholder={SLUG_EXAMPLE} bind:value={slug} />
            <TextField id="plan-price" label={admin_billing_price_field()} placeholder="29.00" type="number" bind:value={price} />
            <SelectField label={admin_billing_interval()} value={interval} options={intervals} onChange={(value) => (interval = value)} />
            <Button type="submit" class="justify-self-start">{admin_billing_create_plan()}</Button>
          </form>
        </Card.Content>
      </Card.Root>
    {/if}
    <h2 class="text-lg font-semibold">{admin_billing_plans()}</h2>
    <ListTable
      {columns}
      {cell}
      rows={plansQuery.data ?? []}
      status={plansQuery.status}
      errorTitle={admin_billing_plans_failed()}
      onRetry={() => plansQuery.refetch()}
      emptyText={admin_billing_no_plans()}
    />
  </div>
</AppPage>
