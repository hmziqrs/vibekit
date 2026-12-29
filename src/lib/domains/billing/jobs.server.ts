import { z } from "zod";

import { endStripeSubscriptionNow } from "./stripe.server.ts";
import { CANCEL_REPLACED_JOB } from "./stripe-events.server.ts";
import { endLapsedUnbilledSubscriptions } from "./subscriptions.server.ts";
import type { JobModule } from "#lib/server/jobs/job-module.ts";

import { requireStripe } from "./service.server.ts";

const END_LAPSED_JOB = "billing.end-lapsed";
const END_LAPSED_EVERY_MS = 300_000;
const replacedSchema = z.object({ stripeSubscriptionId: z.string().min(1) });

export const jobs: JobModule = {
  handlers: {
    [CANCEL_REPLACED_JOB]: {
      run: ({ deps, payload }) =>
        endStripeSubscriptionNow(requireStripe(deps), replacedSchema.parse(payload).stripeSubscriptionId),
    },
    [END_LAPSED_JOB]: {
      run: ({ deps }) => Promise.resolve(endLapsedUnbilledSubscriptions(deps.db)),
    },
  },
  schedules: [{ name: END_LAPSED_JOB, everyMs: END_LAPSED_EVERY_MS }],
};
