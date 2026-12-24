<script lang="ts">
  import { billing_amount } from "#lib/paraglide/messages/billing_amount.js";
  import { billing_cancel } from "#lib/paraglide/messages/billing_cancel.js";
  import { billing_cancel_body } from "#lib/paraglide/messages/billing_cancel_body.js";
  import { billing_cancel_failed } from "#lib/paraglide/messages/billing_cancel_failed.js";
  import { billing_card } from "#lib/paraglide/messages/billing_card.js";
  import { billing_checkout_failed } from "#lib/paraglide/messages/billing_checkout_failed.js";
  import { billing_checkout_invalid } from "#lib/paraglide/messages/billing_checkout_invalid.js";
  import { billing_default } from "#lib/paraglide/messages/billing_default.js";
  import { billing_invoices_failed } from "#lib/paraglide/messages/billing_invoices_failed.js";
  import { billing_invoices_title } from "#lib/paraglide/messages/billing_invoices_title.js";
  import { billing_load_failed } from "#lib/paraglide/messages/billing_load_failed.js";
  import { billing_method_failed } from "#lib/paraglide/messages/billing_method_failed.js";
  import { billing_method_remove_body } from "#lib/paraglide/messages/billing_method_remove_body.js";
  import { billing_method_remove_title } from "#lib/paraglide/messages/billing_method_remove_title.js";
  import { billing_methods_hint } from "#lib/paraglide/messages/billing_methods_hint.js";
  import { billing_methods_none } from "#lib/paraglide/messages/billing_methods_none.js";
  import { billing_methods_title } from "#lib/paraglide/messages/billing_methods_title.js";
  import { billing_none } from "#lib/paraglide/messages/billing_none.js";
  import { billing_none_hint } from "#lib/paraglide/messages/billing_none_hint.js";
  import { billing_per_year } from "#lib/paraglide/messages/billing_per_year.js";
  import { billing_period } from "#lib/paraglide/messages/billing_period.js";
  import { billing_plans_failed } from "#lib/paraglide/messages/billing_plans_failed.js";
  import { billing_plans_title } from "#lib/paraglide/messages/billing_plans_title.js";
  import { billing_pricing_current_plan } from "#lib/paraglide/messages/billing_pricing_current_plan.js";
  import { billing_pricing_free } from "#lib/paraglide/messages/billing_pricing_free.js";
  import { billing_pricing_month } from "#lib/paraglide/messages/billing_pricing_month.js";
  import { billing_reactivate } from "#lib/paraglide/messages/billing_reactivate.js";
  import { billing_reactivate_failed } from "#lib/paraglide/messages/billing_reactivate_failed.js";
  import { billing_set_default } from "#lib/paraglide/messages/billing_set_default.js";
  import { billing_setting } from "#lib/paraglide/messages/billing_setting.js";
  import { billing_subscribe } from "#lib/paraglide/messages/billing_subscribe.js";
  import { billing_switch } from "#lib/paraglide/messages/billing_switch.js";
  import { billing_title } from "#lib/paraglide/messages/billing_title.js";
  import { billing_trial_days } from "#lib/paraglide/messages/billing_trial_days.js";
  import { billing_trial_ends } from "#lib/paraglide/messages/billing_trial_ends.js";
  import { common_created } from "#lib/paraglide/messages/common_created.js";
  import { common_expires_on } from "#lib/paraglide/messages/common_expires_on.js";
  import { common_remove } from "#lib/paraglide/messages/common_remove.js";
  import { common_status } from "#lib/paraglide/messages/common_status.js";
  import { common_unknown } from "#lib/paraglide/messages/common_unknown.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import * as Table from "@hmziqrs/brand-svelte/ui/table";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import * as Card from "@hmziqrs/brand-svelte/ui/card";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import AppTableFrame from "@hmziqrs/brand-svelte/blocks/app/table/app-table-frame.svelte";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

  import { formatDate, formatNumber } from "#lib/i18n.svelte.ts";
  import { checkoutSessionSchema } from "#lib/validators/billing.ts";
  import { attempt, errorText, request } from "#src/routes/(app)/errors.ts";
  import { statusLabel, statusTone } from "#src/routes/(app)/labels.ts";

  interface Plan {
    description: string | null;
    features: string | null;
    id: string;
    interval: "month" | "year";
    name: string;
    priceInCents: number;
    trialDays: number;
  }

  interface Subscription {
    canceledAt: string | null;
    currentPeriodEnd: string;
    currentPeriodStart: string;
    planId: string;
    status: string;
    trialEnd: string | null;
  }

  interface PaymentMethod {
    brand: string | null;
    expiryMonth: number | null;
    expiryYear: number | null;
    id: string;
    isDefault: boolean;
    last4: string | null;
  }

  interface Invoice {
    amountInCents: number;
    createdAt: string;
    currency: string;
    id: string;
    status: string;
  }

  let changing = $state(false);
  let billingError = $state("");
  let canceling = $state(false);
  let settingDefault = $state<string | null>(null);
  let cancelOpen = $state(false);
  let detachOpen = $state(false);
  let detachId = $state("");

  const queryClient = useQueryClient();

  const plansQuery = createQuery(() => ({
    queryFn: async () => (await request<{ plans: Plan[] }>("/api/billing/plans", billing_plans_failed())).plans,
    queryKey: ["billing", "plans"],
  }));

  const subQuery = createQuery(() => ({
    queryFn: async () =>
      (await request<{ subscription: Subscription | null }>("/api/billing/subscription", billing_load_failed()))
        .subscription,
    queryKey: ["billing", "subscription"],
  }));

  const invoicesQuery = createQuery(() => ({
    queryFn: async () =>
      (await request<{ invoices: Invoice[] }>("/api/billing/invoices", billing_invoices_failed())).invoices,
    queryKey: ["billing", "invoices"],
  }));

  const paymentMethodsQuery = createQuery(() => ({
    queryFn: async () =>
      (await request<{ paymentMethods: PaymentMethod[] }>("/api/billing/payment-methods", billing_load_failed()))
        .paymentMethods,
    queryKey: ["billing", "payment-methods"],
  }));

  const currentPlan = $derived(plansQuery.data?.find((p) => p.id === subQuery.data?.planId) ?? null);

  function parseFeatures(features: string | null): string[] {
    if (!features) return [];
    try {
      return JSON.parse(features) as string[];
    } catch {
      return [];
    }
  }

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["billing"] });

  async function handleSubscribe(planId: string) {
    changing = true;
    billingError = "";
    try {
      const parsed = checkoutSessionSchema.safeParse({
        cancelUrl: window.location.href,
        planId,
        successUrl: window.location.href,
      });
      if (!parsed.success) {
        billingError = billing_checkout_invalid();
        return;
      }
      const data = await request<{ url?: string }>("/api/billing/checkout", billing_checkout_failed(), "POST", parsed.data);
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      await refresh();
    } catch (error) {
      billingError = errorText(error, billing_checkout_failed());
    } finally {
      changing = false;
    }
  }

  function handleCancel() {
    return attempt(async () => {
      await request("/api/billing/cancel", billing_cancel_failed(), "POST");
      await refresh();
    }, billing_cancel_failed());
  }

  async function handleReactivate() {
    canceling = true;
    billingError = "";
    try {
      await request("/api/billing/reactivate", billing_reactivate_failed(), "POST");
      await refresh();
    } catch (error) {
      billingError = errorText(error, billing_reactivate_failed());
    } finally {
      canceling = false;
    }
  }

  function handleDetach() {
    return attempt(async () => {
      await request("/api/billing/payment-methods/detach", billing_method_failed(), "POST", {
        paymentMethodId: detachId,
      });
      await refresh();
    }, billing_method_failed());
  }

  async function handleSetDefault(paymentMethodId: string) {
    settingDefault = paymentMethodId;
    billingError = "";
    try {
      await request("/api/billing/payment-methods/set-default", billing_method_failed(), "POST", { paymentMethodId });
      await refresh();
    } catch (error) {
      billingError = errorText(error, billing_method_failed());
    } finally {
      settingDefault = null;
    }
  }

  function cardBrand(brand: string | null): string {
    return brand ? brand.charAt(0).toUpperCase() + brand.slice(1) : billing_card();
  }

  function formatPrice(cents: number, currency = "usd"): string {
    if (cents === 0) return billing_pricing_free();
    return formatNumber(cents / 100, { style: "currency", currency });
  }

  function intervalLabel(interval: Plan["interval"]): string {
    return interval === "month" ? billing_pricing_month() : billing_per_year();
  }
</script>

<ConfirmAction
  bind:open={cancelOpen}
  title={billing_cancel()}
  description={billing_cancel_body()}
  confirmLabel={billing_cancel()}
  onConfirm={handleCancel}
/>
<ConfirmAction
  bind:open={detachOpen}
  title={billing_method_remove_title()}
  description={billing_method_remove_body()}
  confirmLabel={common_remove()}
  onConfirm={handleDetach}
/>

<AppPage>
  <div class="flex flex-col gap-6">
    <AppPageHeader title={billing_title()} />

    {#if billingError}
      <Notice tone="destructive" title={billingError} />
    {/if}

    {#if subQuery.isPending}
      <Skeleton shape="details" />
    {:else if subQuery.data}
      {const sub = $derived(subQuery.data)}
      <Card.Root>
        <Card.Header>
          <Card.Description>{billing_pricing_current_plan()}</Card.Description>
          <Card.Title>{currentPlan?.name ?? common_unknown()}</Card.Title>
        </Card.Header>
        <Card.Content>
          <div class="flex flex-col gap-2 text-sm">
            <Tag tone={statusTone(sub.status)}>{statusLabel(sub.status)}</Tag>
            {#if currentPlan}
              <p>
                {formatPrice(currentPlan.priceInCents)} {intervalLabel(currentPlan.interval)}
                {#if sub.trialEnd}
                  · {billing_trial_ends({ date: formatDate(sub.trialEnd) })}
                {/if}
              </p>
            {/if}
            <p class="text-muted-foreground">
              {billing_period({ start: formatDate(sub.currentPeriodStart), end: formatDate(sub.currentPeriodEnd) })}
            </p>
            <div>
              {#if sub.canceledAt != null}
                <Button onclick={handleReactivate} disabled={canceling}>{billing_reactivate()}</Button>
              {:else}
                <Button variant="outline" onclick={() => (cancelOpen = true)}>{billing_cancel()}</Button>
              {/if}
            </div>
          </div>
        </Card.Content>
      </Card.Root>
    {:else}
      <EmptyState title={billing_none()} description={billing_none_hint()} />
    {/if}

    {#if paymentMethodsQuery.isPending}
      <Skeleton shape="table-rows" rows={2} />
    {:else if paymentMethodsQuery.data && paymentMethodsQuery.data.length > 0}
      <h2 class="text-lg font-medium">{billing_methods_title()}</h2>
      <ul class="flex flex-col divide-y divide-border rounded-card border border-border">
        {#each paymentMethodsQuery.data as pm (pm.id)}
          <li class="flex flex-wrap items-center gap-3 p-4">
            <span class="text-sm font-medium">{cardBrand(pm.brand)}</span>
            <bdi class="text-sm" dir="ltr">•••• {pm.last4 ?? "????"}</bdi>
            {#if pm.isDefault}
              <Tag>{billing_default()}</Tag>
            {/if}
            {#if pm.expiryMonth && pm.expiryYear}
              <span class="text-xs text-muted-foreground">
                {common_expires_on({ date: `${String(pm.expiryMonth).padStart(2, "0")}/${pm.expiryYear}` })}
              </span>
            {/if}
            <span class="ms-auto flex gap-2">
              {#if !pm.isDefault}
                <Button size="sm" variant="ghost" onclick={() => handleSetDefault(pm.id)} disabled={settingDefault === pm.id}>
                  {settingDefault === pm.id ? billing_setting() : billing_set_default()}
                </Button>
              {/if}
              <Button
                size="sm"
                variant="ghost"
                onclick={() => {
                  detachId = pm.id;
                  detachOpen = true;
                }}
              >
                {common_remove()}
              </Button>
            </span>
          </li>
        {/each}
      </ul>
    {:else if subQuery.data}
      <EmptyState title={billing_methods_none()} description={billing_methods_hint()} />
    {/if}

    {#if plansQuery.isPending}
      <Skeleton shape="table-rows" rows={3} />
    {:else if plansQuery.error}
      <ErrorState size="compact" title={billing_plans_failed()} retry onRetry={() => void plansQuery.refetch()} />
    {:else if plansQuery.data && plansQuery.data.length > 0}
      <h2 class="text-lg font-medium">{billing_plans_title()}</h2>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {#each plansQuery.data as plan (plan.id)}
          <Card.Root>
            <Card.Header>
              <Card.Title>{plan.name}</Card.Title>
              <Card.Description>{formatPrice(plan.priceInCents)} {intervalLabel(plan.interval)}</Card.Description>
            </Card.Header>
            <Card.Content>
              <div class="flex flex-col gap-3 text-sm">
                {#if plan.description}
                  <p class="text-muted-foreground">{plan.description}</p>
                {/if}
                {#if parseFeatures(plan.features).length > 0}
                  <ul class="flex list-disc flex-col gap-1 ps-4">
                    {#each parseFeatures(plan.features) as feature (feature)}
                      <li>{feature}</li>
                    {/each}
                  </ul>
                {/if}
                {#if plan.trialDays > 0}
                  <p>{billing_trial_days({ count: plan.trialDays })}</p>
                {/if}
                {#if subQuery.data?.planId === plan.id}
                  <p class="font-medium">{billing_pricing_current_plan()}</p>
                {:else}
                  <Button onclick={() => handleSubscribe(plan.id)} disabled={changing}>
                    {subQuery.data ? billing_switch() : billing_subscribe()}
                  </Button>
                {/if}
              </div>
            </Card.Content>
          </Card.Root>
        {/each}
      </div>
    {/if}

    {#if invoicesQuery.isPending}
      <Skeleton shape="table-rows" rows={3} />
    {:else if invoicesQuery.error}
      <ErrorState size="compact" title={billing_invoices_failed()} retry onRetry={() => void invoicesQuery.refetch()} />
    {:else if invoicesQuery.data && invoicesQuery.data.length > 0}
      <h2 class="text-lg font-medium">{billing_invoices_title()}</h2>
      <AppTableFrame>
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>{billing_amount()}</Table.Head>
              <Table.Head>{common_created()}</Table.Head>
              <Table.Head>{common_status()}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each invoicesQuery.data as invoice (invoice.id)}
              <Table.Row>
                <Table.Cell>{formatPrice(invoice.amountInCents, invoice.currency)}</Table.Cell>
                <Table.Cell>{formatDate(invoice.createdAt)}</Table.Cell>
                <Table.Cell><Tag tone={statusTone(invoice.status)}>{statusLabel(invoice.status)}</Tag></Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </AppTableFrame>
    {/if}
  </div>
</AppPage>
