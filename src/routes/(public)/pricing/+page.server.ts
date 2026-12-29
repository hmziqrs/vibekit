import { getActivePlans } from "#lib/domains/billing/subscriptions.server.ts";

import type { PageServerLoad } from "./$types";

export const prerender = false;

function featureList(json: string | null): string[] {
  if (!json) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return [];
  }
  const list = Array.isArray(parsed) ? parsed : (parsed as { features?: unknown } | null)?.features;
  return Array.isArray(list) ? list.filter((item): item is string => typeof item === "string") : [];
}

export const load: PageServerLoad = async ({ locals }) => {
  const plans = await getActivePlans(locals.deps.db);
  return {
    plans: plans.map((plan) => ({
      currency: plan.currency,
      description: plan.description ?? "",
      features: featureList(plan.features),
      id: plan.id,
      interval: plan.interval,
      name: plan.name,
      priceInCents: plan.priceInCents,
      trialDays: plan.trialDays,
    })),
  };
};
