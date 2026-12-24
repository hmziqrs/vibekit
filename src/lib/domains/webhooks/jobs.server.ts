import { eq } from "drizzle-orm";
import { z } from "zod";

import { webhookDelivery, webhookEndpoint } from "#lib/server/db/tables/index.ts";
import type { JobModule, JobRun } from "#lib/server/jobs/job-module.ts";
import { deliverWebhook, DELIVER_JOB, type DeliveryOptions } from "#lib/server/webhooks.ts";

import { processRetryableDeliveries, relayAuditEvents } from "./service.server.ts";

const RETRY_EVERY_MS = 300_000;
const RELAY_EVERY_MS = 60_000;
const RETRY_BATCH = 25;

const messageSchema = z.object({
  data: z.record(z.string(), z.unknown()),
  endpointId: z.string(),
  eventType: z.string(),
});

export async function deliverJob(
  { deps, jobId, payload }: Pick<JobRun, "deps" | "jobId" | "payload">,
  options: DeliveryOptions = {},
): Promise<void> {
  const { data, endpointId, eventType } = messageSchema.parse(payload);
  const endpoint = deps.db.select().from(webhookEndpoint).where(eq(webhookEndpoint.id, endpointId)).get();
  if (!endpoint?.active) return;
  const sent = deps.db.select({ id: webhookDelivery.id }).from(webhookDelivery).where(eq(webhookDelivery.id, jobId));
  if (sent.get()) return;
  await deliverWebhook(deps.db, endpoint, eventType, data, { ...options, id: jobId });
}

export const jobs: JobModule = {
  handlers: {
    [DELIVER_JOB]: { concurrency: 4, run: (run) => deliverJob(run) },
    "webhook.retry-due": {
      run: async ({ deps }) => {
        await processRetryableDeliveries(deps.db, RETRY_BATCH);
      },
    },
    "webhook.audit-relay": {
      run: ({ deps }) => {
        relayAuditEvents(deps.db);
        return Promise.resolve();
      },
    },
  },
  schedules: [
    { name: "webhook.retry-due", everyMs: RETRY_EVERY_MS },
    { name: "webhook.audit-relay", everyMs: RELAY_EVERY_MS },
  ],
};
