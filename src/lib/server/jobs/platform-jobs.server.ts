import type { Db, Transaction } from "#lib/server/db/client.server.ts";
import { EMAIL_JOB } from "#lib/server/email/queued-client.server.ts";
import { createMailTransport, type MailTransport } from "#lib/server/email/transport.server.ts";
import type { Env } from "#lib/server/env.server.ts";
import { writeVariants } from "#lib/server/image-variants.server.ts";
import type { JobModule, JobRun } from "#lib/server/jobs/job-module.ts";
import { runCleanup } from "#lib/server/maintenance/cleanup.server.ts";
import { enqueue, PermanentJobError } from "#lib/server/queue/queue.server.ts";
import { z } from "zod";

const VARIANTS_JOB = "image.variants";
const VARIANT_SOURCES = new Set(["image/gif", "image/jpeg", "image/png", "image/webp"]);
const DAY_MS = 24 * 60 * 60 * 1000;
const CLEANUP_HOUR_UTC = 3;

const mailSchema = z.object({
  to: z.string(),
  fromName: z.string().optional(),
  locale: z.string(),
  subject: z.string(),
  text: z.string(),
  html: z.string(),
  unsubscribeUrl: z.string().optional(),
  headers: z.record(z.string(), z.string()).optional(),
});

export function enqueueImageVariants(db: Db | Transaction, key: string, contentType: string): string | null {
  if (!VARIANT_SOURCES.has(contentType)) return null;
  return enqueue(db, { name: VARIANTS_JOB, payload: { key }, dedupeKey: `${VARIANTS_JOB}:${key}` });
}

export async function sendEmailJob(
  { jobId, payload, signal }: Pick<JobRun, "jobId" | "payload" | "signal">,
  env: Pick<Env, "emailFrom">,
  transport: MailTransport,
): Promise<void> {
  const message = mailSchema.parse(payload);
  const domain = env.emailFrom.split("@")[1] ?? "localhost";
  const headers = { ...message.headers, "Message-ID": `<${jobId}@${domain}>` };
  const result = await transport.send({ ...message, headers }, signal);
  if (!result.ok) throw new PermanentJobError(result.responseCode);
}

export const platformJobs: JobModule = {
  handlers: {
    [EMAIL_JOB]: {
      concurrency: 2,
      run: (run) => sendEmailJob(run, run.deps.env, createMailTransport(run.deps.env)),
    },
    [VARIANTS_JOB]: {
      concurrency: 1,
      run: ({ deps, payload, signal }) =>
        writeVariants(deps.storage, z.object({ key: z.string() }).parse(payload).key, signal),
    },
    "cleanup.daily": {
      run: async ({ deps }) => {
        await runCleanup(deps.db);
      },
    },
  },
  schedules: [{ name: "cleanup.daily", everyMs: DAY_MS, offsetMs: CLEANUP_HOUR_UTC * 60 * 60 * 1000 }],
};
