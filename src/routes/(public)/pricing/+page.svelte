<script lang="ts">
  import PricingCard from "@hmziqrs/brand-svelte/blocks/site/pricing-card.svelte";
  import SitePage from "@hmziqrs/brand-svelte/blocks/site/site-page.svelte";
  import StatusPanel from "@hmziqrs/brand-svelte/blocks/site/status-panel.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { formatNumber } from "#lib/i18n.svelte.ts";
  import { billing_pricing_get_started } from "#lib/paraglide/messages/billing_pricing_get_started.js";
  import { billing_pricing_month } from "#lib/paraglide/messages/billing_pricing_month.js";
  import { home_cta_start } from "#lib/paraglide/messages/home_cta_start.js";
  import { pricing_billed_monthly } from "#lib/paraglide/messages/pricing_billed_monthly.js";
  import { pricing_billed_yearly } from "#lib/paraglide/messages/pricing_billed_yearly.js";
  import { pricing_db_label } from "#lib/paraglide/messages/pricing_db_label.js";
  import { pricing_empty_body } from "#lib/paraglide/messages/pricing_empty_body.js";
  import { pricing_empty_contact } from "#lib/paraglide/messages/pricing_empty_contact.js";
  import { pricing_empty_title } from "#lib/paraglide/messages/pricing_empty_title.js";
  import { pricing_plans_title } from "#lib/paraglide/messages/pricing_plans_title.js";
  import { pricing_title } from "#lib/paraglide/messages/pricing_title.js";
  import { pricing_trial_note } from "#lib/paraglide/messages/pricing_trial_note.js";
  import { pricing_year } from "#lib/paraglide/messages/pricing_year.js";

  const { data } = $props();

  const tiers = $derived(
    data.plans.map((plan) => {
      const yearly = plan.interval === "year";
      const price = formatNumber(plan.priceInCents / 100, {
        style: "currency",
        currency: plan.currency.toUpperCase(),
        minimumFractionDigits: plan.priceInCents % 100 === 0 ? 0 : 2,
      });
      const billed = yearly ? pricing_billed_yearly() : pricing_billed_monthly();
      return {
        id: plan.id,
        tier: {
          name: plan.name,
          tab: plan.name,
          for: plan.description,
          art: "database" as const,
          amount: [price],
          unit: [yearly ? pricing_year() : billing_pricing_month()],
          short: [price],
          note: [plan.trialDays > 0 ? pricing_trial_note({ days: plan.trialDays }) : billed],
          cta: plan.priceInCents === 0 ? home_cta_start() : billing_pricing_get_started(),
          act: billing_pricing_get_started(),
          href: "/register",
          items: plan.features,
        },
      };
    }),
  );
</script>

<SitePage title={pricing_title()} note={pricing_db_label()}>
  {#if tiers.length > 0}
    <h2 class="sr-only">{pricing_plans_title()}</h2>
    <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {#each tiers as { id, tier } (id)}
        <PricingCard {tier} />
      {/each}
    </div>
  {:else}
    <StatusPanel as="h2" title={pricing_empty_title()} lede={pricing_empty_body()}>
      {#snippet actions()}
        <Button href="/contact">{pricing_empty_contact()}</Button>
      {/snippet}
    </StatusPanel>
  {/if}
</SitePage>
